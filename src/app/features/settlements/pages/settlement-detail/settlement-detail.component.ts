import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, map, of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  SETTLEMENT_REASON_MAX_LENGTH,
  SETTLEMENT_REASON_MIN_LENGTH,
  SETTLEMENT_SIGNED_MONEY_PATTERN,
  Settlement,
  canApproveSettlement,
  canDisputeSettlement,
  canResolveSettlementDispute,
} from '@domain/models/settlement.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { settlementStatusLabels, settlementStatusVariant } from '../settlement-views';

/** Which panel the page is collecting input for. */
type SettlementAction = 'approve' | 'dispute' | 'adjust';

/**
 * One vendor statement, and the four things a finance admin can do to it.
 *
 * ⚠️ **There are no line items.** `SettlementController::show` eager-loads
 * `lines` and `payouts`, but `SettlementResource` serialises neither, so the
 * breakdown behind the three totals is simply not readable from this guard.
 * The page shows the totals it does get and says the breakdown is unavailable
 * rather than leaving an empty table that looks broken.
 *
 * **Approving creates a payout**, and the response is that payout rather than
 * the statement — so the page re-reads the statement afterwards and links
 * straight to the payout it just created.
 *
 * ⚠️ **Adjusting does not touch this statement.** The adjustment is vendor- and
 * currency-scoped and lands in a *future* period (BR-SP-005); the id in the
 * path only records which statement was being reviewed. The panel says so.
 */
@Component({
  selector: 'app-settlement-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    LocalDateTimePipe,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-detail.component.html',
  styleUrl: './settlement-detail.component.scss',
})
export class SettlementDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettlementsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly actionSubmit = createAsyncFormSubmit();

  readonly permissions = SETTLEMENT_PERMISSIONS;
  readonly reasonMaxLength = SETTLEMENT_REASON_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  /**
   * Approving re-reads the statement it just changed; dimming the body keeps
   * the totals and the new payout link in place instead of blanking them.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Settlement | null>(null);
  private readonly recordId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => settlementStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('settlements.emptyValue'));
  readonly statusVariant = settlementStatusVariant;

  readonly actionBusy = this.actionSubmit.busy;
  readonly actionError = this.actionSubmit.formError;
  readonly pendingAction = signal<SettlementAction | null>(null);
  /** Set once a payout exists, so the page can point at it. */
  readonly createdPayoutId = signal<number | null>(null);

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly canApprove = computed(() =>
    canApproveSettlement(this.record()?.status ?? null, this.record()?.net_amount),
  );
  readonly canDispute = computed(() => canDisputeSettlement(this.record()?.status ?? null));
  readonly canResolve = computed(() => canResolveSettlementDispute(this.record()?.status ?? null));

  readonly vendorSource: EntitySelectSource = (query) =>
    this.vendors.vendorOptionsSource({ search: query.search, per_page: query.per_page });

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  readonly canReadPayoutAccounts = computed(() =>
    this.permissionService.has(
      this.session.tenantAdmin()?.role ?? null,
      VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
    ),
  );
  readonly payoutAccountSource: EntitySelectSource = (query) => {
    const vendorId = this.record()?.vendor_id;
    if (!vendorId) {
      return of(undefined);
    }
    return this.vendors
      .listPayoutAccounts({
        ...query,
        vendorId,
        isVerified: 1,
      })
      .pipe(
        map(
          (page) =>
            page && {
              ...page,
              items: page.items.map((account) => ({
                id: account.id,
                name: [
                  account.provider,
                  account.external_account_reference_masked,
                  '#' + account.id,
                ]
                  .filter(Boolean)
                  .join(' · '),
              })),
            },
        ),
      );
  };

  readonly approveForm = this.fb.group({
    vendor_payout_account_id: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
    ]),
    note: ['', Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH)],
  });

  readonly disputeForm = this.fb.group({
    reason: [
      '',
      [
        Validators.required,
        Validators.minLength(SETTLEMENT_REASON_MIN_LENGTH),
        Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH),
      ],
    ],
  });

  readonly adjustForm = this.fb.group({
    vendor_id: this.fb.control<number | null>(null, Validators.required),
    currency_id: this.fb.control<number | null>(null, Validators.required),
    amount: ['', [Validators.required, Validators.pattern(SETTLEMENT_SIGNED_MONEY_PATTERN)]],
    reason: [
      '',
      [
        Validators.required,
        Validators.minLength(SETTLEMENT_REASON_MIN_LENGTH),
        Validators.maxLength(SETTLEMENT_REASON_MAX_LENGTH),
      ],
    ],
  });

  readonly amountRows = computed(() => {
    const record = this.record();
    if (!record) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('settlements.columns.gross'),
        value: formatMoney(record.gross_amount, this.locale),
      },
      {
        label: this.i18n.instant('settlements.columns.commission'),
        value: formatMoney(record.commission_amount, this.locale),
      },
      {
        label: this.i18n.instant('settlements.columns.net'),
        value: formatMoney(record.net_amount, this.locale),
      },
      {
        // What could not be paid this period and rolls into the next one.
        label: this.i18n.instant('settlements.fields.carryForward'),
        value: formatMoney(record.carry_forward_amount, this.locale),
      },
      {
        label: this.i18n.instant('settlements.columns.currency'),
        value:
          this.currencyLookup.nameFor(record.currency_id) ??
          `${this.i18n.instant('relationships.currency')} #${record.currency_id}`,
      },
    ];
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/settlements']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.refreshing.set(false);
      this.record.set(null);
      this.status.set('not-found');
      return;
    }

    // A re-read of the statement already on screen keeps it rendered; only a
    // first load — or a different statement — shows the loading block.
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showSettlement(id)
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
          // Prefill the adjustment with this statement's own vendor and
          // currency, which is what a late correction almost always targets.
          this.adjustForm.patchValue({
            vendor_id: record.vendor_id,
            currency_id: record.currency_id,
          });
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

  startAction(action: SettlementAction): void {
    this.pendingAction.set(action);
    this.actionSubmit.setFormError(null);
  }

  cancelAction(): void {
    this.pendingAction.set(null);
    this.actionSubmit.setFormError(null);
  }

  /** Creates the payout; the response *is* that payout, not the statement. */
  submitApprove(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.approveForm)) {
      return;
    }

    const raw = this.approveForm.getRawValue();

    this.api
      .approveSettlement(
        id,
        {
          vendor_payout_account_id: raw.vendor_payout_account_id as number,
          note: raw.note.trim() || null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payout) => {
          this.actionSubmit.finish();
          this.toast.success('settlements.approve.success');
          this.createdPayoutId.set(payout?.id ?? null);
          this.cancelAction();
          this.reload();
        },
        error: (error: ApiError) => {
          // 409 is a statement that is not CLOSED; 422 is a non-positive net.
          this.actionSubmit.fail(error, {
            form: this.approveForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  submitDispute(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.disputeForm)) {
      return;
    }

    this.api
      .disputeSettlement(
        id,
        { reason: this.disputeForm.getRawValue().reason.trim() },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.actionSubmit.finish();
          this.toast.success('settlements.dispute.success');
          this.cancelAction();
          // The route answers the fresh statement, so it is used directly.
          if (updated) {
            this.record.set(updated);
          } else {
            this.reload();
          }
        },
        error: (error: ApiError) => {
          this.actionSubmit.fail(error, {
            form: this.disputeForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  confirmResolve(): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'settlements.resolve.title',
        body: 'settlements.resolve.prompt',
        confirmLabel: 'settlements.resolve.confirm',
        destructive: false,
      },
      () => this.api.resolveSettlementDispute(id),
      {
        success: 'settlements.resolve.success',
        onSuccess: (updated) => {
          if (updated) {
            this.record.set(updated);
          } else {
            this.reload();
          }
        },
      },
    );
  }

  /** Lands in a future period — it does not rewrite this statement. */
  submitAdjust(): void {
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.adjustForm)) {
      return;
    }

    const raw = this.adjustForm.getRawValue();
    const amount = raw.amount.trim();

    if (/^-?0*(\.0*)?$/.test(amount)) {
      this.actionSubmit.setFormError('settlements.adjust.errors.amountNonZero');
      return;
    }

    this.api
      .adjustSettlement(
        id,
        {
          vendor_id: raw.vendor_id as number,
          currency_id: raw.currency_id as number,
          amount,
          reason: raw.reason.trim(),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionSubmit.finish();
          this.toast.success('settlements.adjust.success');
          this.cancelAction();
          // Nothing on this statement changed, so there is nothing to re-read.
        },
        error: (error: ApiError) => {
          this.actionSubmit.fail(error, {
            form: this.adjustForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }
}
