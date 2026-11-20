import { fieldError } from '@shared/forms/form-errors';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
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
  Payout,
  PayoutEvidenceOutcome,
  PayoutEvidencePayload,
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
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  SettlementWriteOptions,
  SettlementsApiService,
} from '../../services/settlements-api.service';
import { PAYOUT_PERMISSIONS } from '../../settlements.permissions';
import { payoutStatusLabels, payoutStatusVariant } from '../settlement-views';

type PayoutFormAction =
  'process' | 'paid' | 'fail' | 'hold' | 'cancel' | 'recover' | 'unknown' | 'evidence';

const BANK_IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const BANK_IDENTIFIER_MAX_LENGTH = 128;
const BANK_EVIDENCE_MAX_LENGTH = 255;
const TRANSFER_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
@Component({
  selector: 'app-payout-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntitySelectComponent,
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
  private readonly currencies = inject(CurrencyLookupService);
  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.currencies({ search: query.search, per_page: query.per_page });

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
      !this.reviewedLegacyAttempt() &&
      (!this.needsOutcomeEvidence() || record.evidence_outcome === 'not_executed') &&
      this.permissionService.has(
        this.session.tenantAdmin()?.role ?? null,
        VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
      )
    );
  });

  readonly fieldError = fieldError;
  readonly permissions = PAYOUT_PERMISSIONS;
  readonly bankIdentifierMaxLength = BANK_IDENTIFIER_MAX_LENGTH;
  readonly bankEvidenceMaxLength = BANK_EVIDENCE_MAX_LENGTH;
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

  readonly needsOutcomeEvidence = computed(() => {
    const record = this.record();
    return record?.requires_outcome_evidence ?? !!record?.processing_at;
  });
  private readonly reviewedLegacyAttempt = computed(() => {
    const record = this.record();
    return (
      !!record?.evidence_verified_by_id &&
      record.processing_actor_id == null &&
      record.evidence_verified_by_id === this.session.tenantAdmin()?.id
    );
  });
  readonly platformHold = computed(() => this.record()?.hold_origin === 'platform');
  readonly inFlight = computed(
    () =>
      this.statusValue() === PayoutStatus.PROCESSING ||
      this.statusValue() === PayoutStatus.OUTCOME_UNKNOWN,
  );
  readonly canProcess = computed(() => {
    const record = this.record();
    if (record?.can_process !== undefined) return record.can_process;
    return (
      canProcessPayout(this.statusValue()) &&
      !record?.destination_review_required &&
      !this.needsOutcomeEvidence() &&
      (!record?.available_at || Date.parse(record.available_at) <= Date.now())
    );
  });
  readonly canRecordPaid = computed(
    () =>
      canRecordPayoutPaid(this.statusValue()) &&
      this.record()?.evidence_outcome === 'paid' &&
      this.record()?.evidence_verified_by_id !== this.session.tenantAdmin()?.id,
  );
  readonly canFail = computed(
    () =>
      canFailPayout(this.statusValue()) &&
      this.record()?.evidence_outcome === 'not_executed' &&
      !this.reviewedLegacyAttempt(),
  );
  readonly canRetry = computed(
    () =>
      canRetryPayout(this.statusValue()) &&
      !this.record()?.destination_review_required &&
      !this.reviewedLegacyAttempt() &&
      (!this.needsOutcomeEvidence() || this.record()?.evidence_outcome === 'not_executed'),
  );
  readonly canHold = computed(() => canHoldPayout(this.statusValue()));
  readonly canRelease = computed(
    () => canReleasePayout(this.statusValue()) && !this.platformHold(),
  );
  readonly canCancel = computed(
    () =>
      canCancelPayout(this.statusValue()) &&
      !this.platformHold() &&
      !this.reviewedLegacyAttempt() &&
      this.record()?.evidence_outcome !== 'paid' &&
      (!(this.inFlight() || this.needsOutcomeEvidence()) ||
        this.record()?.evidence_outcome === 'not_executed'),
  );
  readonly canMarkUnknown = computed(
    () =>
      (this.statusValue() === PayoutStatus.PROCESSING ||
        this.statusValue() === PayoutStatus.PENDING) &&
      this.needsOutcomeEvidence(),
  );
  readonly canVerifyEvidence = computed(() => {
    const record = this.record();
    if (
      !record ||
      record.evidence_outcome ||
      record.processing_actor_id === this.session.tenantAdmin()?.id
    ) {
      return false;
    }
    return (
      this.inFlight() ||
      (this.needsOutcomeEvidence() &&
        (record.status === PayoutStatus.PENDING ||
          record.status === PayoutStatus.HELD ||
          record.status === PayoutStatus.FAILED ||
          record.status === PayoutStatus.CANCELLED))
    );
  });
  readonly evidenceCanBePaid = computed(
    () =>
      this.statusValue() !== PayoutStatus.CANCELLED && this.record()?.can_match_destination_evidence !== false,
  );
  readonly selectedEvidenceOutcome = signal<PayoutEvidenceOutcome | null>(null);
  readonly processReplay = signal(false);
  readonly processUnconfirmed = signal(false);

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

  readonly processForm = this.fb.group({
    bank_account_reference: ['', [Validators.required, Validators.pattern(BANK_IDENTIFIER)]],
  });

  readonly paidForm = this.fb.group({
    note: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  readonly evidenceForm = this.fb.group({
    evidence_reference: ['', [Validators.required, Validators.maxLength(BANK_EVIDENCE_MAX_LENGTH)]],
    bank_account_reference: [
      '',
      [
        Validators.required,
        Validators.maxLength(BANK_IDENTIFIER_MAX_LENGTH),
        Validators.pattern(BANK_IDENTIFIER),
      ],
    ],
    paid: this.fb.group({
      bank_transaction_id: [
        '',
        [
          Validators.required,
          Validators.maxLength(BANK_IDENTIFIER_MAX_LENGTH),
          Validators.pattern(BANK_IDENTIFIER),
        ],
      ],
      amount: ['', [Validators.required, Validators.pattern(/^\d{1,10}(?:\.\d{1,2})?$/)]],
      currency_id: this.fb.control<number | null>(null, Validators.required),
      destination_reference: ['', [Validators.required, Validators.maxLength(255)]],
      transferred_at: ['', [Validators.required, Validators.pattern(TRANSFER_TIMESTAMP)]],
    }),
  });

  readonly unknownForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)]],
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
  });

  readonly cancelForm = this.fb.group({
    reason: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      if (this.recordId() !== id) {
        this.cancelAction();
        this.processReplay.set(false);
        this.processUnconfirmed.set(false);
      }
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
    if (this.actionBusy()) return;
    this.cancelAction();
    if (action === 'process') this.processForm.reset();
    if (action === 'recover') this.recoverForm.reset();
    if (action === 'evidence') this.resetEvidenceForm();
    this.pendingAction.set(action);
    this.actionSubmit.setFormError(null);
  }

  cancelAction(): void {
    if (this.pendingAction() === 'process') this.processForm.reset();
    if (this.pendingAction() === 'recover') this.recoverForm.reset();
    if (this.pendingAction() === 'evidence') this.resetEvidenceForm();
    this.pendingAction.set(null);
    this.actionSubmit.setFormError(null);
  }

  selectEvidenceOutcome(outcome: PayoutEvidenceOutcome | null): void {
    this.selectedEvidenceOutcome.set(outcome);
    if (outcome === 'paid') {
      this.evidenceForm.controls.paid.enable();
    } else {
      this.evidenceForm.controls.paid.reset();
      this.evidenceForm.controls.paid.disable();
    }
  }

  private resetEvidenceForm(): void {
    this.evidenceForm.reset();
    this.selectEvidenceOutcome(null);
  }

  submitProcess(): void {
    const id = this.recordId();
    if (id === null || !this.canProcess() || !this.actionSubmit.begin(this.processForm)) return;

    this.api
      .processPayout(
        id,
        {
          bank_account_reference: this.processForm.controls.bank_account_reference.value
            .trim()
            .toUpperCase(),
        },
        this.writeOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.processUnconfirmed.set(false);
          this.processReplay.set(updated?.action_replayed === true);
          this.applyResult(updated, 'settlements.payouts.process.success');
        },
        error: (error: ApiError) => {
          this.actionSubmit.fail(error, { form: this.processForm });
          if (error.statusCode === 0 || error.statusCode >= 500) {
            this.processUnconfirmed.set(true);
            this.reload();
          }
        },
      });
  }

  confirmRetry(): void {
    this.runBodyless('retry', (id, options) => this.api.retryPayout(id, options));
  }

  confirmRelease(): void {
    this.runBodyless('release', (id, options) => this.api.releasePayout(id, options));
  }

  submitPaid(): void {
    const id = this.recordId();
    if (id === null || !this.canRecordPaid() || !this.actionSubmit.begin(this.paidForm)) return;

    this.api
      .recordPayoutPaid(
        id,
        { note: this.paidForm.controls.note.value.trim() || null },
        this.writeOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.paid.success'),
        error: (error: ApiError) => this.actionSubmit.fail(error, { form: this.paidForm }),
      });
  }

  submitUnknown(): void {
    const id = this.recordId();
    if (id === null || !this.canMarkUnknown() || !this.actionSubmit.begin(this.unknownForm)) return;

    this.api
      .recordPayoutOutcomeUnknown(
        id,
        { reason: this.unknownForm.controls.reason.value.trim() },
        this.writeOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.unknown.success'),
        error: (error: ApiError) => this.actionSubmit.fail(error, { form: this.unknownForm }),
      });
  }

  submitEvidence(): void {
    const id = this.recordId();
    if (
      id === null ||
      !this.canVerifyEvidence() ||
      this.selectedEvidenceOutcome() === null ||
      !this.actionSubmit.begin(this.evidenceForm)
    )
      return;

    const { evidence_reference, bank_account_reference, paid } = this.evidenceForm.getRawValue();
    const base = {
      evidence_reference: evidence_reference.trim(),
      bank_account_reference: bank_account_reference.trim().toUpperCase(),
    };
    let payload: PayoutEvidencePayload = { outcome: 'not_executed', ...base };
    if (this.selectedEvidenceOutcome() === 'paid') {
      if (!this.evidenceCanBePaid() || paid.currency_id === null) {
        this.actionSubmit.finish();
        this.actionSubmit.setFormError('validation.summary');
        return;
      }
      payload = {
        outcome: 'paid',
        ...base,
        bank_transaction_id: paid.bank_transaction_id.trim().toUpperCase(),
        amount: paid.amount.trim(),
        currency_id: paid.currency_id,
        destination_reference: paid.destination_reference.trim(),
        transferred_at: paid.transferred_at.trim(),
      };
    }

    this.api
      .verifyPayoutEvidence(id, payload, this.writeOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.evidence.success'),
        error: (error: ApiError) => {
          // The API fields are flat while the conditional controls live in a
          // subgroup. Surface the server error without storing proof details.
          this.actionSubmit.fail(error);
        },
      });
  }

  submitFail(): void {
    const id = this.recordId();
    if (id === null || !this.canFail() || !this.actionSubmit.begin(this.failForm)) {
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
        this.writeOptions(),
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
    if (id === null || !this.canHold() || !this.actionSubmit.begin(this.holdForm)) {
      return;
    }

    this.api
      .holdPayout(id, { reason: this.holdForm.getRawValue().reason.trim() }, this.writeOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.applyResult(updated, 'settlements.payouts.hold.success'),
        error: (error: ApiError) =>
          this.actionSubmit.fail(error, { form: this.holdForm, defaultMessage: 'errors.generic' }),
      });
  }

  submitRecovery(): void {
    const id = this.recordId();
    if (id === null || !this.canRecover() || !this.actionSubmit.begin(this.recoverForm)) return;
    const raw = this.recoverForm.getRawValue();
    const account = raw.vendor_payout_account_id;
    const reason = raw.reason.trim();
    if (!account || !reason) {
      this.actionSubmit.finish();
      this.actionSubmit.setFormError('settlements.payouts.recover.required');
      return;
    }

    this.api
      .recoverPayout(
        id,
        {
          vendor_payout_account_id: account,
          reason,
        },
        this.writeOptions(),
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
    if (id === null || !this.canCancel() || !this.actionSubmit.begin(this.cancelForm)) {
      return;
    }

    const reason = this.cancelForm.getRawValue().reason.trim();
    const options = this.writeOptions();
    this.actionSubmit.finish();

    this.confirm.run(
      {
        title: 'settlements.payouts.cancel.title',
        body: 'settlements.payouts.cancel.prompt',
        confirmLabel: 'settlements.payouts.cancel.confirm',
        destructive: true,
      },
      () => {
        this.actionSubmit.beginRequest();
        return this.api
          .cancelPayout(id, { reason: reason || null }, options)
          .pipe(finalize(() => this.actionSubmit.finish()));
      },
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
    action: 'retry' | 'release',
    call: (
      id: number,
      options: SettlementWriteOptions,
    ) => ReturnType<SettlementsApiService['processPayout']>,
  ): void {
    const id = this.recordId();
    if (
      id === null ||
      this.actionBusy() ||
      (action === 'retry' && !this.canRetry()) ||
      (action === 'release' && !this.canRelease())
    )
      return;

    const options = this.writeOptions();
    this.confirm.run(
      {
        title: `settlements.payouts.${action}.title`,
        body: `settlements.payouts.${action}.prompt`,
        confirmLabel: `settlements.payouts.${action}.confirm`,
        destructive: false,
      },
      () => call(id, options),
      {
        success: `settlements.payouts.${action}.success`,
        onSuccess: (updated) => {
          if (this.recordId() === id) this.applyRecord(updated);
        },
      },
    );
  }

  private writeOptions(): SettlementWriteOptions {
    return { ...formWriteOptions(), revision: this.record()?.updated_at ?? null };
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
