import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import {
  SupportTicketPriority,
  SupportTicketPriorityValues,
} from '@domain/enums/support-ticket-priority';
import {
  SupportTicketStatus,
  SupportTicketStatusValues,
} from '@domain/enums/support-ticket-status';
import {
  SUPPORT_TICKET_RESPONSE_MAX_LENGTH,
  SupportTicket,
  isEmptySupportTicketUpdate,
  toSupportTicketUpdatePayload,
} from '@domain/models/support-ticket.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketWorkflowComponent } from '../../components/support-ticket-workflow/support-ticket-workflow.component';
import {
  supportTicketCreatorLink,
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketStatusVariant,
} from '../support-ticket-views';

/**
 * One ticket, with the moderation form inline.
 *
 * There is no `:id/edit` route because there is nothing else to edit: the
 * whole write is `response`, `status` and `priority`, so answering a ticket
 * happens where the ticket is read. `unsavedChangesGuard` is attached to this
 * route rather than to a separate editor.
 *
 * ⚠️ **The conversation is not readable.** `showWith()` eager-loads `messages`
 * and `attachments`, but the tenant resource serialises neither — so the
 * screen can show the original description, the one `response`, and one
 * attachment URL. The copy says so rather than implying the thread is empty.
 *
 * ⚠️ **Nothing can be un-said.** Every rule is `sometimes`, not `nullable`, so
 * a response can be overwritten but never cleared, and the form does not offer
 * a control that pretends otherwise.
 *
 * The write answers a message, not the ticket, and stamps
 * `reviewed_by`/`reviewed_at` server-side — so a successful save refetches.
 */
@Component({
  selector: 'app-support-ticket-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
    SupportTicketWorkflowComponent,
  ],
  templateUrl: './support-ticket-detail.component.html',
  styleUrl: './support-ticket-detail.component.scss',
})
export class SupportTicketDetailComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SupportTicketsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly workflow = viewChild(SupportTicketWorkflowComponent);
  private detailRequest?: Subscription;

  readonly permissions = SUPPORT_TICKET_PERMISSIONS;
  readonly responseMaxLength = SUPPORT_TICKET_RESPONSE_MAX_LENGTH;
  readonly statuses = SupportTicketStatusValues;
  readonly priorities = SupportTicketPriorityValues;

  readonly status = signal<PageStatus>('loading');
  /**
   * The save answers a message, not the ticket, so it always refetches. That
   * refetch dims the body rather than replacing the ticket — and the answer
   * just written — with a loading block mid-task.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<SupportTicket | null>(null);
  private readonly recordId = signal<number | null>(null);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('supportTickets.emptyValue'));

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value ?? null, this.locale, 'medium', this.dash());
  }
  readonly statusVariant = supportTicketStatusVariant;
  readonly priorityVariant = supportTicketPriorityVariant;

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly creatorLabel = computed(() =>
    supportTicketCreatorLabel(this.record()?.creator, this.i18n),
  );
  /** Non-null only for a customer; every other actor has no page here. */
  readonly creatorLink = computed(() => supportTicketCreatorLink(this.record()?.creator));
  readonly creatorId = computed(() => this.record()?.creator?.id ?? null);

  readonly detailRows = computed(() => {
    const ticket = this.record();
    if (!ticket) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('supportTickets.columns.raisedAt'),
        format: 'date' as const,
        value: ticket.created_at ?? this.dash(),
      },
      {
        label: this.i18n.instant('supportTickets.fields.reviewedAt'),
        format: 'date' as const,
        value: ticket.reviewed_at ?? this.dash(),
      },
      {
        // Only present once someone has answered; the name comes from the
        // reviewedBy relation, which only `show` loads.
        label: this.i18n.instant('supportTickets.fields.reviewedBy'),
        value: ticket.reviewed_by?.name ?? this.dash(),
      },
    ];
  });

  readonly form = this.fb.group({
    response: ['', Validators.maxLength(SUPPORT_TICKET_RESPONSE_MAX_LENGTH)],
    status: this.fb.control<SupportTicketStatus | null>(null),
    priority: this.fb.control<SupportTicketPriority | null>(null),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.workflow()?.hasUnsavedChanges() || this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/support-tickets']);
  }

  reload(): void {
    this.detailRequest?.unsubscribe();
    const id = this.recordId();
    if (id === null) {
      this.refreshing.set(false);
      this.record.set(null);
      this.status.set('not-found');
      return;
    }

    // A re-read of the ticket already on screen keeps it rendered; only a
    // first load — or a different ticket — shows the loading block.
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.detailRequest = this.api
      .showRecord(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.refreshing.set(false)),
      )
      .subscribe({
        next: (ticket) => {
          if (!ticket) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.record.set(ticket);
          this.patch(ticket);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    const id = this.recordId();
    if (id === null || !this.submitState.begin(this.form)) {
      return;
    }

    const payload = toSupportTicketUpdatePayload(this.form.getRawValue());

    // Every rule is `sometimes`, so an empty payload is a valid request that
    // changes nothing — and would still stamp the reviewer. Refuse it here.
    if (isEmptySupportTicketUpdate(payload)) {
      this.submitState.finish();
      this.submitState.setFormError('supportTickets.moderation.nothingToSave');
      return;
    }

    this.api
      .updateRecord(id, payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('supportTickets.moderation.saved');
          // The response carries no ticket, and the reviewer stamp is applied
          // server-side, so the only way to show it is to read again.
          this.reload();
        },
        error: (error: ApiError) =>
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
      });
  }

  private patch(ticket: SupportTicket): void {
    this.form.patchValue({
      response: ticket.response ?? '',
      status: ticket.status,
      priority: ticket.priority,
    });
    this.form.markAsPristine();
  }
}
