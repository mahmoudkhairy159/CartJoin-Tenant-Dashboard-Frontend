import { DatePipe, DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize, map } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import {
  SupportTicketPriority,
  SupportTicketPriorityValues,
} from '@domain/enums/support-ticket-priority';
import { SupportTicket, SupportTicketAttachment } from '@domain/models/support-ticket.model';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import {
  supportTicketPriorityLabels,
  supportTicketStatusLabels,
  supportTicketTopicLabel,
} from '../../pages/support-ticket-views';

type AssigneeType = 'admin' | 'tenant_admin';

@Component({
  selector: 'app-support-ticket-workflow',
  imports: [
    DatePipe,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './support-ticket-workflow.component.html',
  styles: [
    `
      :host {
        display: grid;
        gap: 1rem;
        min-width: 0;
      }
      .ticket-section {
        display: grid;
        gap: 0.75rem;
      }
      .ticket-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }
      .ticket-attachments {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .ticket-attachments button {
        max-width: 100%;
        overflow-wrap: anywhere;
      }
      .ticket-event {
        border-inline-start: 2px solid currentColor;
        padding-inline-start: 0.75rem;
      }
      .ticket-event p {
        margin: 0.25rem 0;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .ticket-event--internal {
        border-inline-start: 4px double currentColor;
      }
      .ticket-control {
        display: grid;
        gap: 0.25rem;
      }
      .ticket-control :is(select, input, textarea) {
        padding: 0.4rem;
        font: inherit;
        color: inherit;
      }
    `,
  ],
})
export class SupportTicketWorkflowComponent {
  private readonly api = inject(SupportTicketsApiService);
  private readonly staff = inject(TenantAdminsApiService);
  private readonly session = inject(SessionStore);
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  readonly ticket = input.required<SupportTicket>();
  readonly refreshing = input(false);
  readonly changed = output<void>();
  readonly permissions = SUPPORT_TICKET_PERMISSIONS;
  readonly busy = signal(false);
  readonly locked = computed(() => this.busy() || this.refreshing());
  readonly failed = signal<string | null>(null);
  readonly draft = signal('');
  readonly visibilities = SupportTicketVisibility;
  readonly visibility = signal<SupportTicketVisibility>(SupportTicketVisibility.PUBLIC);
  readonly files = signal<readonly File[]>([]);
  readonly destination = signal<SupportTicketStatus | null>(null);
  readonly reason = signal('');
  readonly escalationReason = signal('');
  readonly priority = signal<SupportTicketPriority | null>(null);
  readonly assigneeType = signal<AssigneeType>('tenant_admin');
  readonly assigneeId = signal<number | null>(null);
  readonly selfId = computed(() => this.session.tenantAdmin()?.id ?? null);
  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly priorities = SupportTicketPriorityValues;
  readonly language = this.i18n.language;
  readonly destinations = computed(() => this.ticket().allowed_statuses ?? []);
  readonly terminal = computed(
    () =>
      this.ticket().status === SupportTicketStatus.CLOSED ||
      this.ticket().status === SupportTicketStatus.REJECTED,
  );
  readonly isOpen = computed(() => {
    const status = this.ticket().status;
    return (
      status === SupportTicketStatus.SUBMITTED ||
      status === SupportTicketStatus.REVIEWING ||
      status === SupportTicketStatus.WAITING_ON_CUSTOMER
    );
  });
  readonly composeVisibility = computed(() =>
    this.isOpen() ? this.visibility() : SupportTicketVisibility.INTERNAL,
  );
  readonly assigneeSource: EntitySelectSource = ({ search, per_page, page }) => {
    const query = { search, per_page, page, isActive: 1 as const, blocked: 0 as const };
    return this.staff.list(query).pipe(map((result) => this.options(result)));
  };

  private options<T extends { items: { id: number; name: string }[] }>(page: T | undefined) {
    return page && { ...page, items: page.items.map(({ id, name }) => ({ id, name })) };
  }

  hasUnsavedChanges(): boolean {
    return !!(
      this.draft().trim() ||
      this.files().length ||
      this.reason().trim() ||
      this.escalationReason().trim()
    );
  }

  topicLabel(topic: SupportTicketTopic): string {
    return supportTicketTopicLabel(topic, this.i18n);
  }

  attach(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (
      files.length + this.files().length > 5 ||
      files.some(
        (file) => file.size > 5 * 1024 * 1024 || !/\.(jpe?g|png|webp|pdf)$/i.test(file.name),
      )
    ) {
      this.failed.set('supportTickets.workflow.fileInvalid');
      return;
    }
    this.failed.set(null);
    this.files.update((current) => [...current, ...files]);
  }

  removeFile(index: number): void {
    this.files.update((files) => files.filter((_, position) => position !== index));
  }

  reply(): void {
    const body = this.draft().trim();
    if (!body) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.reply(id, body, this.composeVisibility(), this.files(), version), () => {
      this.draft.set('');
      this.files.set([]);
    });
  }

  transition(): void {
    const status = this.destination();
    if (status === null || !this.destinations().includes(status)) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.transition(id, status, this.reason().trim(), version), () => {
      this.destination.set(null);
      this.reason.set('');
    });
  }

  assign(assigneeId: number | null, type = this.assigneeType()): void {
    const { id, version } = this.ticket();
    this.mutate(this.api.assign(id, assigneeId, type, version), () => this.assigneeId.set(null));
  }

  changePriority(): void {
    const priority = this.priority();
    if (priority === null) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.changePriority(id, priority, version), () => this.priority.set(null));
  }

  escalate(): void {
    const reason = this.escalationReason().trim();
    if (!reason) return;
    const { id, version } = this.ticket();
    this.mutate(this.api.escalate(id, reason, version), () => this.escalationReason.set(''));
  }

  download(attachment: SupportTicketAttachment): void {
    this.run(this.api.downloadAttachment(this.ticket().id, attachment.id), (file) =>
      downloadBlob(file, attachment.file_name, this.doc),
    );
  }

  downloadLegacyImage(): void {
    const { id } = this.ticket();
    this.run(this.api.downloadLegacyImage(id), (file) =>
      downloadBlob(file, `ticket-${id}-image`, this.doc),
    );
  }

  private mutate(request: Observable<unknown>, finish: () => void): void {
    this.run(request, () => {
      finish();
      this.toast.success('supportTickets.workflow.saved');
      this.changed.emit();
    });
  }

  private run<T>(request: Observable<T>, next: (result: T) => void): void {
    if (this.locked()) return;
    this.busy.set(true);
    this.failed.set(null);
    request
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next,
        error: (error: { statusCode?: number; status?: number; message?: string }) => {
          if (error.statusCode === 409 || error.status === 409) {
            this.failed.set('supportTickets.workflow.conflict');
            this.changed.emit();
          } else {
            this.failed.set(error.message || 'supportTickets.workflow.failed');
          }
        },
      });
  }
}
