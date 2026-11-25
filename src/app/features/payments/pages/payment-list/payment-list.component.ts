import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
  signal,
} from '@angular/core';
import { formatMoney, MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Payment } from '@domain/models/payment.model';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
import { RECONCILIATION_PERMISSIONS } from '@features/marketplace-operations/reconciliation.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { PAYMENT_PERMISSIONS } from '../../payments.permissions';
import { PAYMENT_FILTER_SPEC, PaymentFilters } from '../../models/payment-filters.model';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  awaitsManualCapture,
  canApproveManualCapture,
  paymentColumns,
  paymentFilters,
  paymentStatusLabels,
  paymentStatusVariant,
} from '../payment-views';

/**
 * Payments taken against this store's orders.
 *
 * Read-only, with one exception: a **manual capture** — a bank transfer whose
 * proof someone has to look at — can be approved or rejected here. Those two
 * actions and the proof itself all sit behind `payments.capture.confirm`, so a
 * role with only `payments.show` sees the payment and not its evidence.
 *
 * There is no detail route: the resource carries no more on `show` than the row
 * already has, so a second request would show the same fields.
 */
@Component({
  selector: 'app-payment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './payment-list.component.html',
  styleUrl: './payment-list.component.scss',
})
export class PaymentListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PAYMENT_PERMISSIONS;

  readonly busyId = signal<number | null>(null);
  readonly actionError = signal<string | null>(null);
  /** The payment whose rejection reason is being typed, if any. */
  readonly rejectingId = signal<number | null>(null);

  private list!: ListPageController<Payment, PaymentFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => paymentColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => paymentFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('payments.emptyValue'));
  readonly statusVariant = paymentStatusVariant;
  readonly awaitsCapture = awaitsManualCapture;
  readonly canApproveCapture = canApproveManualCapture;
  readonly canReadReconciliation = computed(() =>
    this.permissions.has(
      this.session.tenantAdmin()?.role,
      RECONCILIATION_PERMISSIONS['payment-reconciliation'].show,
    ),
  );

  readonly rejectForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  ngOnInit(): void {
    this.list = new ListPageController<Payment, PaymentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: PAYMENT_FILTER_SPEC,
        fetch: (query) => this.api.listPayments(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Whether this operator may act on a capture at all. */
  canConfirmCapture(): boolean {
    return this.permissions.has(
      this.session.tenantAdmin()?.role,
      PAYMENT_PERMISSIONS.confirmCapture,
    );
  }

  /**
   * Fetches the proof and opens it.
   *
   * It has to be fetched rather than linked: the bearer token is added by an
   * interceptor, so a browser tab pointed at the URL would arrive without it
   * and 401. The blob is turned into an object URL, opened, and revoked once
   * the tab has had a chance to read it.
   */
  openProof(payment: Payment): void {
    if (this.busyId() !== null) {
      return;
    }
    this.actionError.set(null);
    this.busyId.set(payment.id);

    this.api
      .proof(payment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.busyId.set(null);
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank', 'noopener');
          // The new tab reads the blob synchronously on open; revoking on the
          // next macrotask frees it without racing that read.
          setTimeout(() => URL.revokeObjectURL(url), 0);
        },
        error: (error: ApiError) => {
          this.busyId.set(null);
          this.actionError.set(
            error.statusCode === 404
              ? 'payments.proof.errors.unavailable'
              : error.message || 'payments.proof.errors.failed',
          );
        },
      });
  }

  approve(payment: Payment): void {
    if (!canApproveManualCapture(payment)) return;
    const currency = payment.currency?.code?.trim() || this.fallbackCurrency(payment.currency_id);
    // Keep the recorded two decimals even when the currency's display precision differs.
    const amount = formatMoney(payment.amount, this.i18n.language());
    this.confirm.run(
      {
        title: 'payments.approve.title',
        body: currency ? 'payments.approve.prompt' : 'payments.approve.currencyUnavailable',
        detail: {
          label: 'payments.columns.amount',
          value: currency ? `${amount} ${currency}` : amount,
        },
        confirmLabel: 'payments.actions.approve',
      },
      () => this.api.approvePayment(payment.id, formWriteOptions()),
      {
        success: 'payments.approve.success',
        onSuccess: () => this.list.reload(),
      },
    );
  }

  private fallbackCurrency(currencyId: Payment['currency_id']): string | undefined {
    const role = this.session.tenantAdmin()?.role;
    return currencyId !== null && this.permissions.has(role, CURRENCY_PERMISSIONS.show)
      ? this.injector.get(CurrencyLookup).codeFor(currencyId)
      : undefined;
  }

  startReject(payment: Payment): void {
    this.rejectingId.set(payment.id);
    this.rejectForm.reset({ reason: '' });
    this.actionError.set(null);
  }

  cancelReject(): void {
    this.rejectingId.set(null);
    this.actionError.set(null);
  }

  confirmReject(): void {
    const id = this.rejectingId();
    if (id === null || this.busyId() !== null) {
      return;
    }

    this.rejectForm.markAllAsTouched();
    if (this.rejectForm.invalid) {
      this.actionError.set('payments.reject.errors.reasonRequired');
      return;
    }

    this.actionError.set(null);
    this.busyId.set(id);

    this.api
      .rejectPayment(id, { reason: this.rejectForm.getRawValue().reason }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.rejectingId.set(null);
          this.toast.success('payments.reject.success');
          this.list.reload();
        },
        error: (error: ApiError) => {
          this.busyId.set(null);
          this.actionError.set(error.message || 'errors.generic');
        },
      });
  }
}
