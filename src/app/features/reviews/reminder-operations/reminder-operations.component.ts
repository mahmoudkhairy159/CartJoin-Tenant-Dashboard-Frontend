import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  ReminderDetail,
  ReminderListing,
  ReminderWork,
  ReminderOperationsApiService,
} from './reminder-operations-api.service';

const states = new Set([
  'pending',
  'retry',
  'attention',
  'expired',
  'suppressed',
  'completed',
  'legacy_transport_unknown',
  'legacy_pending_unknown',
  'accepted_test',
  'in_app_available',
]);
const outcomes = new Set([
  'attempted',
  'accepted_test',
  'in_app_available',
  'suppressed',
  'failed',
  'retry_requested',
]);
// Unknown future server values never become a raw user-facing message.
const reasons = new Set([
  'disabled',
  'store_inactive',
  'order_not_delivered',
  'test_source',
  'recipient_changed',
  'account_ineligible',
  'relationship_ineligible',
  'already_reviewed',
  'feature_disabled',
  'consent_missing',
  'notice_changed',
  'contact_unverified',
  'contact_changed',
  'transport_unavailable',
  'attempt_failed',
  'deadline',
]);

@Component({
  selector: 'app-review-reminder-operations',
  standalone: true,
  imports: [
    LoadingBlockComponent,
    DatePipe,
    ReactiveFormsModule,
    TranslatePipe,
    HasPermissionDirective,
    EntityCardComponent,
    ActionButtonComponent,
  ],
  templateUrl: './reminder-operations.component.html',
  styleUrl: './reminder-operations.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderOperationsComponent {
  readonly language = inject(I18nService).language;
  private readonly api = inject(ReminderOperationsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  readonly data = signal<ReminderListing | null>(null);
  readonly detail = signal<ReminderDetail | null>(null);
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly error = signal(false);
  readonly detailError = signal(false);
  readonly retrying = signal(false);
  readonly page = signal(1);
  readonly selected = signal<number | null>(null);
  readonly retryPermission: PermissionKey = 'review-reminders.retry';
  readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]],
  });
  private listGeneration = 0;
  private detailGeneration = 0;
  constructor() {
    this.load();
  }
  statusKey(value: string) {
    return `reviewReminders.status.${states.has(value) ? value : 'unknown'}`;
  }
  outcomeKey(value: string) {
    return `reviewReminders.outcome.${outcomes.has(value) ? value : 'unknown'}`;
  }
  reasonKey(value: string | null) {
    return `reviewReminders.reasons.${value && reasons.has(value) ? value : 'unknown'}`;
  }
  channelKey(value: string) {
    return `reviewReminders.channel.${value === 'in_app' || value === 'sms_test' ? value : 'unknown'}`;
  }
  legacy(work: ReminderWork): boolean {
    return (
      work.legacy_transport_unknown ||
      work.status === 'legacy_transport_unknown' ||
      work.status === 'legacy_pending_unknown'
    );
  }
  canRetry(work: ReminderWork | undefined): boolean {
    return !!work && work.can_retry && work.status === 'retry' && !this.legacy(work);
  }
  load(page = this.page()): void {
    const generation = ++this.listGeneration;
    ++this.detailGeneration;
    this.loading.set(true);
    this.error.set(false);
    this.selected.set(null);
    this.detail.set(null);
    this.detailLoading.set(false);
    this.detailError.set(false);
    this.form.reset();
    this.api
      .list(page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (generation !== this.listGeneration) return;
          this.data.set(data ?? null);
          this.error.set(!data);
          this.page.set(data?.current_page ?? page);
          this.loading.set(false);
        },
        error: () => {
          if (generation !== this.listGeneration) return;
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  inspect(id: number, page = 1): void {
    const generation = ++this.detailGeneration;
    if (this.selected() !== id) {
      this.form.reset();
      this.detail.set(null);
    }
    this.selected.set(id);
    this.detailLoading.set(true);
    this.detailError.set(false);
    this.api
      .show(id, page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (generation !== this.detailGeneration) return;
          this.detail.set(data ?? null);
          this.detailError.set(!data);
          this.detailLoading.set(false);
        },
        error: () => {
          if (generation !== this.detailGeneration) return;
          this.detail.set(null);
          this.detailLoading.set(false);
          this.detailError.set(true);
        },
      });
  }
  close(): void {
    ++this.detailGeneration;
    this.selected.set(null);
    this.detail.set(null);
    this.detailLoading.set(false);
    this.detailError.set(false);
    this.form.reset();
  }
  retry(): void {
    const work = this.detail()?.work;
    const reason = this.form.controls.reason.value.trim();
    this.form.markAllAsTouched();
    if (
      !this.canRetry(work) ||
      !work ||
      this.retrying() ||
      this.detailLoading() ||
      work.id !== this.selected() ||
      this.form.invalid ||
      reason.length < 3
    )
      return;
    const generation = this.detailGeneration;
    this.confirm.run(
      { title: 'reviewReminders.retry', body: 'reviewReminders.confirm', destructive: false },
      () => {
        if (
          this.retrying() ||
          generation !== this.detailGeneration ||
          this.selected() !== work.id ||
          !this.canRetry(this.detail()?.work)
        )
          return EMPTY;
        this.retrying.set(true);
        return this.api.retry(work.id, reason).pipe(finalize(() => this.retrying.set(false)));
      },
      {
        success: 'reviewReminders.queued',
        onSuccess: () => this.load(),
        onError: () => {
          this.load();
        },
      },
    );
  }
}
