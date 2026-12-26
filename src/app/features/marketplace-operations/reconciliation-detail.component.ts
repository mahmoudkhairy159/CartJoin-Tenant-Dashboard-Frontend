import { MoneyPipe } from '@shared/pipes/money.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { OperationsApiService } from './operations-api.service';
import {
  ReconciliationAction,
  ReconciliationCase,
  ReconciliationCommand,
  ReconciliationSelection,
} from './reconciliation.models';
import { RECONCILIATION_PERMISSIONS } from './reconciliation.permissions';

@Component({
  selector: 'app-reconciliation-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
    HasPermissionDirective,
    EntityLinkComponent,
    LocalDateTimePipe,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './reconciliation-detail.component.html',
  styleUrl: './reconciliation-detail.component.scss',
})
export class ReconciliationDetailComponent {
  private readonly api = inject(OperationsApiService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  readonly selection = input.required<ReconciliationSelection>();
  readonly closed = output<void>();
  readonly changed = output<void>();
  readonly record = signal<ReconciliationCase | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly stale = signal(false);
  readonly saved = signal(false);
  readonly eventId = signal<number | null>(null);
  readonly reference = signal('');
  readonly checkingMessage = computed(() => {
    const command = this.record()?.events?.find(({ type }) =>
      ['check_requested', 'evidence_submitted', 'replacement_requested'].includes(type),
    );
    return command?.type === 'replacement_requested'
      ? 'operations.finance.replacementAccepted'
      : 'operations.finance.checkAccepted';
  });
  private readonly reloadVersion = signal(0);
  private readonly requests = new Map<ReconciliationAction, { signature: string; key: string }>();

  constructor() {
    effect((onCleanup) => {
      const selected = this.selection();
      this.reloadVersion();
      this.record.set(null);
      this.loading.set(true);
      this.error.set('');
      this.stale.set(false);
      const load = this.api.reconciliationDetail(selected).subscribe({
        next: (record) => {
          if (selected !== this.selection()) return;
          this.loading.set(false);
          if (!this.matchesSelection(record, selected)) {
            this.error.set('operations.finance.detailError');
            return;
          }
          this.record.set(record);
        },
        error: () => {
          if (selected !== this.selection()) return;
          this.loading.set(false);
          this.error.set('operations.finance.detailError');
        },
      });
      onCleanup(() => load.unsubscribe());
    });
  }

  reload(): void {
    if (!this.busy()) this.reloadVersion.update((value) => value + 1);
  }

  can(action: ReconciliationAction): boolean {
    const selected = this.selection();
    const actor = this.session.tenantAdmin();
    const record = this.record();
    if (
      !this.matchesSelection(record, selected) ||
      actor?.tenant_id !== selected.tenantId ||
      this.loading() ||
      this.busy() ||
      this.stale() ||
      !record.actions.includes(action)
    ) {
      return false;
    }
    const section = RECONCILIATION_PERMISSIONS[selected.queue];
    const permission =
      action === 'replace-failed-leg'
        ? RECONCILIATION_PERMISSIONS['refund-reconciliation'].retry
        : section.review;
    return (
      (action !== 'replace-failed-leg' || selected.queue === 'refund-reconciliation') &&
      this.permissions.has(actor.role, section.show) &&
      this.permissions.has(actor.role, permission)
    );
  }

  validEvidence(): boolean {
    const eventId = this.eventId();
    const reference = this.reference().trim();
    return (
      (eventId === null || (Number.isSafeInteger(eventId) && eventId > 0)) &&
      (!reference || /^[A-Za-z0-9_.:-]{1,128}$/.test(reference)) &&
      (eventId !== null || reference.length > 0)
    );
  }

  submit(action: Exclude<ReconciliationAction, 'replace-failed-leg'>): void {
    this.send(action)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (item) => this.afterCommand(item),
        error: (error: ApiError) => this.fail(error),
      });
  }

  confirmReplacement(): void {
    if (!this.can('replace-failed-leg')) return;
    const selected = this.selection();
    const revision = this.record()?.revision;
    this.confirm.run(
      {
        title: 'operations.finance.replaceTitle',
        body: 'operations.finance.replaceBody',
        confirmLabel: 'operations.finance.actions.replace-failed-leg',
        destructive: true,
      },
      () =>
        selected === this.selection() && revision === this.record()?.revision
          ? this.send('replace-failed-leg')
          : EMPTY,
      {
        success: 'operations.finance.saved',
        onSuccess: (item) => this.afterCommand(item),
        onError: (error) => {
          this.fail(error);
          return true;
        },
      },
    );
  }

  private send(action: ReconciliationAction) {
    const record = this.record();
    if (!record || !this.can(action) || (action === 'submit-evidence' && !this.validEvidence())) {
      return EMPTY;
    }
    const body: Omit<ReconciliationCommand, 'request_key'> = { revision: record.revision };
    if (action === 'submit-evidence') {
      const eventId = this.eventId();
      const reference = this.reference().trim();
      if (eventId !== null) body.event_id = eventId;
      if (reference) body.reference = reference;
    }
    const selected = this.selection();
    const signature = JSON.stringify([selected, body]);
    const previous = this.requests.get(action);
    const requestKey = previous?.signature === signature ? previous.key : newIdempotencyKey();
    this.requests.set(action, { signature, key: requestKey });
    this.busy.set(true);
    this.error.set('');
    this.saved.set(false);
    return this.api
      .reconciliationCommand(selected, action, { ...body, request_key: requestKey })
      .pipe(finalize(() => this.busy.set(false)));
  }

  private afterCommand(record: ReconciliationCase | undefined): void {
    if (!this.matchesSelection(record, this.selection())) {
      this.error.set('operations.finance.actionError');
      return;
    }
    this.record.set(record);
    this.eventId.set(null);
    this.reference.set('');
    this.saved.set(true);
    this.requests.clear();
    this.changed.emit();
    // Both check commands return the acceptance receipt before the worker runs.
    this.reloadVersion.update((value) => value + 1);
  }

  private fail(error: ApiError): void {
    this.saved.set(false);
    this.stale.set(error.statusCode === 409);
    this.error.set(
      error.statusCode === 422
        ? 'operations.finance.evidenceInvalid'
        : error.statusCode === 409
          ? 'operations.finance.stale'
          : 'operations.finance.actionError',
    );
  }

  private matchesSelection(
    record: ReconciliationCase | null | undefined,
    selected: ReconciliationSelection,
  ): record is ReconciliationCase {
    return record?.id === selected.id && record.tenant_id === selected.tenantId;
  }
}
