import { fieldError } from '@shared/forms/form-errors';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { verifiedPayoutAccountsPicker } from '../../services/verified-payout-accounts-picker';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  PAYOUT_PROVIDER_MAX_LENGTH,
  PAYOUT_REFERENCE_MAX_LENGTH,
  Payout,
  SETTLEMENT_REASON_MAX_LENGTH,
  SETTLEMENT_REASON_MIN_LENGTH,
  canCancelPayout,
  canFailPayout,
  canHoldPayout,
  canProcessPayout,
  canRecordPayoutPaid,
  canReleasePayout,
  canRetryPayout,
} from '@domain/models/settlement.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { toBackendDateTime } from '@shared/forms/date-time-input';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { PAYOUT_PERMISSIONS } from '../../settlements.permissions';
import { payoutStatusLabels, payoutStatusVariant } from '../settlement-views';

/** The two transitions that collect input before they run. */
type PayoutFormAction = 'paid' | 'fail' | 'hold' | 'cancel' | 'recover';

/**
 * One bank transfer, and the seven moves that drive it.
 *
 * **Only the legal move is offered.** Every refusal is a 409, and the state
 * machine is mirrored in `settlement.model.ts`: pending → processing → paid or
 * failed, failed → pending by retry, pending/processing → held → pending, and
 * cancel from anything that has not finished.
 *
 * **Retry has its own permission key** (`payouts.retry`); the other six share
 * `payouts.update`, so a role can be allowed to re-attempt a failed transfer
 * without being allowed to start or complete one.
 *
 * **Recording a payment needs evidence** — provider, reference and timestamp —
 * and the reference is unique per tenant and provider, so reusing one is
 * refused rather than silently overwriting the earlier transfer.
 *
 * `destination_snapshot` is a masked, immutable copy of the payout account as
 * it was when the payout was created; it is never raw credentials and never
 * re-read from the account, which is why it is shown as stored.
 */
@Component({
  selector: 'app-payout-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntitySelectComponent,
    DateTimeFieldComponent,
    LocalDateTimePipe,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-detail.component.html',
  styleUrl: './payout-detail.component.scss',
})
export class PayoutDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettlementsApiService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly actionSubmit = createAsyncFormSubmit();

  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  private readonly recoveryKeys = new Map<string, string>();

  readonly payoutAccountSource = verifiedPayoutAccountsPicker(
    inject(TenantVendorsApiService),
    () => this.record()?.vendor_id,
  );
  readonly canRecover = computed(() => {
    const record = this.record();
    return (
      record?.status === PayoutStatus.CANCELLED &&
      record.settlement_id !== null &&
      !record.replacement_payout_id &&
      !record.transfer_reference &&
      !record.transferred_at &&
      !record.paid_at &&
      this.permissionService.has(
        this.session.tenantAdmin()?.role ?? null,
        VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
      )
    );
  });

  readonly fieldError = fieldError;
  readonly permissions = PAYOUT_PERMISSIONS;
  readonly providerMaxLength = PAYOUT_PROVIDER_MAX_LENGTH;
  readonly referenceMaxLength = PAYOUT_REFERENCE_MAX_LENGTH;
  readonly reasonMaxLength = SETTLEMENT_REASON_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  /**
   * A re-read with the payout already on screen dims the body instead of
   * swapping it for a loading block, so the operator keeps their place.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Payout | null>(null);
  private readonly recordId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('settlements.emptyValue'));
  readonly statusVariant = payoutStatusVariant;

  readonly actionBusy = this.actionSubmit.busy;
  readonly actionError = this.actionSubmit.formError;
  readonly pendingAction = signal<PayoutFormAction | null>(null);

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  private readonly statusValue = computed(() => this.record()?.status ?? null);

  readonly canProcess = computed(() => canProcessPayout(this.statusValue()));
  readonly canRecordPaid = computed(() => canRecordPayoutPaid(this.statusValue()));
  readonly canFail = computed(() => canFailPayout(this.statusValue()));
  readonly canRetry = computed(() => canRetryPayout(this.statusValue()));
  readonly canHold = computed(() => canHoldPayout(this.statusValue()));
  readonly canRelease = computed(() => canReleasePayout(this.statusValue()));
  readonly canCancel = computed(() => canCancelPayout(this.statusValue()));

  readonly summaryRows = computed(() => {
    const record = this.record();
    if (!record) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('settlements.columns.currency'),
        value: this.currencyLookup.codeFor(record.currency_id) ?? `#${record.currency_id}`,
      },
      // Neither the vendor nor the settlement is a plain row: both link out,
      // so both are projected into the card's template instead.
      {
        label: this.i18n.instant('settlements.payouts.fields.provider'),
        value: record.provider ?? this.dash(),
      },
      {
        label: this.i18n.instant('settlements.payouts.columns.reference'),
        format: 'reference' as const,
        value: record.transfer_reference ?? this.dash(),
      },
    ];
  });

  readonly paidForm = this.fb.group({
    provider: ['', [Validators.required, Validators.maxLength(PAYOUT_PROVIDER_MAX_LENGTH)]],
    transfer_reference: [
      '',
      [Validators.required, Validators.maxLength(PAYOUT_REFERENCE_MAX_LENGTH)],
    ],
    transferred_at: ['', Validators.required],
    proof_reference: ['', Validators.maxLength(PAYOUT_REFERENCE_MAX_LENGTH)],
    note: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  readonly failForm = this.fb.group({
    failure_code: ['', Validators.maxLength(64)],
    failure_reason: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  readonly holdForm = this.fb.group({
    reason: [
      '',
      [
        Validators.required,
        Validators.minLength(SETTLEMENT_REASON_MIN_LENGTH),
        Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH),
      ],
    ],
  });

  readonly recoverForm = this.fb.group({
    vendor_payout_account_id: this.fb.control<number | null>(null, Validators.required),
    reason: ['', [Validators.required, Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)]],
    transfer_confirmed_absent: [false, Validators.requiredTrue],
  });

  readonly cancelForm = this.fb.group({
    reason: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      if (this.recordId() !== id) this.cancelAction();
      this.recordId.set(id);
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/payouts']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.refreshing.set(false);
      this.record.set(null);
      this.status.set('not-found');
      return;
    }

    // A re-read of the payout already on screen keeps it rendered; only a
    // first load — or a different payout — falls back to the loading block.
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showPayout(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.refreshing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (!record) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.record.set(record);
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

  startAction(action: PayoutFormAction): void {
    if (action === 'recover') this.recoverForm.reset();
    this.pendingAction.set(action);
    this.actionSubmit.setFormError(null);
  }

  cancelAction(): void {
    if (this.pendingAction() === 'recover') this.recoverForm.reset();
    this.pendingAction.set(null);
    this.actionSubmit.setFormError(null);
  }

  // ------------------------------------------------------------------
  // The three bodyless transitions — confirmed, not formed
  // ------------------------------------------------------------------

  confirmProcess(): void {
    this.runBodyless('process', (id) => this.api.processPayout(id));
  }

  confirmRetry(): void {
    this.runBodyless('retry', (id) => this.api.retryPayout(id));
  }

  confirmRelease(): void {
    this.runBodyless('release', (id) => this.api.releasePayout(id));
  }

  // ------------------------------------------------------------------
  // The four transitions that collect input
  // ------------------------------------------------------------------

  submitPaid(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.paidForm)) {
      return;
    }

    const raw = this.paidForm.getRawValue();

    this.api
      .recordPayoutPaid(
        id,
        {
          provider: raw.provider.trim(),
          transfer_reference: raw.transfer_reference.trim(),
          transferred_at: toBackendDateTime(raw.transferred_at) ?? raw.transferred_at,
          proof_reference: raw.proof_reference.trim() || null,
          note: raw.note.trim() || null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.paid.success'),
        error: (error: ApiError) => {
          // A reused reference is refused here rather than overwriting the
          // earlier transfer, and arrives as the server's own message.
          this.actionSubmit.fail(error, {
            form: this.paidForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  submitFail(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.failForm)) {
      return;
    }

    const raw = this.failForm.getRawValue();

    this.api
      .failPayout(
        id,
        {
          failure_code: raw.failure_code.trim() || null,
          failure_reason: raw.failure_reason.trim() || null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.fail.success'),
        error: (error: ApiError) =>
          this.actionSubmit.fail(error, { form: this.failForm, defaultMessage: 'errors.generic' }),
      });
  }

  submitHold(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.holdForm)) {
      return;
    }

    this.api
      .holdPayout(id, { reason: this.holdForm.getRawValue().reason.trim() }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.hold.success'),
        error: (error: ApiError) =>
          this.actionSubmit.fail(error, { form: this.holdForm, defaultMessage: 'errors.generic' }),
      });
  }

  submitRecovery(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.recoverForm)) return;
    const raw = this.recoverForm.getRawValue();
    const account = raw.vendor_payout_account_id;
    const reason = raw.reason.trim();
    if (!account || !reason || !raw.transfer_confirmed_absent) {
      this.actionSubmit.finish();
      this.actionSubmit.setFormError('settlements.payouts.recover.required');
      return;
    }

    const fingerprint = JSON.stringify([id, account, reason]);
    const key = this.recoveryKeys.get(fingerprint) ?? newIdempotencyKey();
    this.recoveryKeys.set(fingerprint, key);

    this.api
      .recoverPayout(
        id,
        {
          vendor_payout_account_id: account,
          reason,
          transfer_confirmed_absent: true,
          idempotency_key: key,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (replacement) => {
          this.actionSubmit.finish();
          if (this.recordId() !== id) return;
          if (!replacement) {
            this.actionSubmit.setFormError('errors.generic');
            return;
          }
          this.recoveryKeys.delete(fingerprint);
          this.cancelAction();
          void this.router.navigate(['/payouts', replacement.id]);
        },
        error: (error: ApiError) => {
          if (this.recordId() === id) {
            this.actionSubmit.fail(error, {
              form: this.recoverForm,
              defaultMessage: 'errors.generic',
            });
          } else {
            this.actionSubmit.finish();
          }
        },
      });
  }

  submitCancel(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.cancelForm)) {
      return;
    }

    const reason = this.cancelForm.getRawValue().reason.trim();

    this.confirm.run(
      {
        title: 'settlements.payouts.cancel.title',
        body: 'settlements.payouts.cancel.prompt',
        confirmLabel: 'settlements.payouts.cancel.confirm',
        destructive: true,
      },
      () => this.api.cancelPayout(id, { reason: reason || null }, formWriteOptions()),
      {
        success: 'settlements.payouts.cancel.success',
        onSuccess: (updated) => {
          this.actionSubmit.finish();
          this.cancelAction();
          this.applyRecord(updated);
        },
      },
    );
  }

  private runBodyless(
    action: 'process' | 'retry' | 'release',
    call: (id: number) => ReturnType<SettlementsApiService['processPayout']>,
  ): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: `settlements.payouts.${action}.title`,
        body: `settlements.payouts.${action}.prompt`,
        confirmLabel: `settlements.payouts.${action}.confirm`,
        destructive: false,
      },
      () => call(id),
      {
        success: `settlements.payouts.${action}.success`,
        onSuccess: (updated) => this.applyRecord(updated),
      },
    );
  }

  private applyResult(updated: Payout | undefined, successKey: string): void {
    this.actionSubmit.finish();
    this.toast.success(successKey);
    this.cancelAction();
    this.applyRecord(updated);
  }

  /** Every transition answers the fresh payout, so a re-read is unnecessary. */
  private applyRecord(updated: Payout | undefined): void {
    if (updated) {
      this.record.set(updated);
    } else {
      this.reload();
    }
  }
}
