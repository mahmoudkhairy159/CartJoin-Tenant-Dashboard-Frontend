import { DropdownOption } from '@domain/models/dropdown-option.model';
import { emptyPaginated } from '@shared/utils/list-query';
import { map, merge, of } from 'rxjs';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { OrdersApiService } from '@features/orders/services/orders-api.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import {
  COMMISSION_REASON_MAX_LENGTH,
  COMMISSION_SIGNED_MONEY_PATTERN,
  CommissionAdjustment,
  MANUAL_COMMISSION_ADJUSTMENT_TYPES,
} from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import {
  COMMISSION_ADJUSTMENT_FILTER_SPEC,
  COMMISSION_PAGE_SIZE_OPTIONS,
  CommissionAdjustmentFilters,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import {
  adjustmentColumns,
  adjustmentFilters,
  adjustmentTypeLabels,
  adjustmentTypeVariant,
} from '../commission-views';

/**
 * Manual corrections to captured commission, and the form that writes them.
 *
 * **Reading is `commission.show`; writing is `commission.adjust`.** The form is
 * therefore gated separately from the table it sits under.
 *
 * ⚠️ **Only three of the five types are writable.** Refund and return belong to
 * the refund pipeline and are rejected here, so the select offers correction,
 * goodwill and manual — and `withValidator` requires a reason for **all three**,
 * which makes `reason` effectively required even though `rules()` marks it
 * nullable.
 *
 * **An adjustment is an immutable ledger entry**: the API has no show, update
 * or delete, and a mistake is corrected by writing its opposite. That is why
 * the amount is signed.
 */
@Component({
  selector: 'app-commission-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-adjustment-list.component.html',
  styleUrl: './commission-adjustment-list.component.scss',
})
export class CommissionAdjustmentListComponent implements OnInit {
  private readonly orderLookup = inject(OrdersApiService);
  readonly canReadOrder = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, ORDER_PERMISSIONS.show),
  );
  readonly orderItemSource: EntitySelectSource = ({ search, per_page }) => {
    const orderId = this.form.controls.order_id.value;
    if (orderId === null) {
      return of(emptyPaginated<DropdownOption>({ per_page }));
    }
    return this.orderLookup.show(orderId).pipe(
      map((order) => {
        const options = (order?.items ?? [])
          .map((item) => ({
            id: item.id,
            name: [item.product_name, item.variant_name, item.sku, '#' + item.id]
              .filter(Boolean)
              .join(' · '),
          }))
          .filter((item) => item.name.toLowerCase().includes(search?.toLowerCase() ?? ''));
        return { ...emptyPaginated({ per_page }), items: options.slice(0, per_page) };
      }),
    );
  };

  constructor() {
    const controls = this.form.controls;
    merge(controls.vendor_id.valueChanges, controls.currency_id.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        controls.order_id.reset();
        controls.order_item_commission_id.reset();
      });
    controls.order_id.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => {
      controls.order_item_id.reset();
      if (id !== null) controls.order_item_commission_id.reset();
    });
    controls.order_item_commission_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        if (id !== null) controls.order_id.reset();
      });
  }

  readonly orderSource: EntitySelectSource = ({ search }) => {
    const { vendor_id, currency_id } = this.form.getRawValue();
    if (!vendor_id || !currency_id) return of(undefined);
    return this.orderLookup.orderOptions(search, { vendorId: vendor_id, currencyId: currency_id });
  };

  readonly commissionSource: EntitySelectSource = ({ search, per_page }) => {
    const { vendor_id, currency_id } = this.form.getRawValue();
    if (!vendor_id || !currency_id) return of(undefined);
    return this.api
      .listCommissions({ search, per_page, vendorId: vendor_id, currencyId: currency_id })
      .pipe(
        map(
          (page) =>
            page && {
              ...page,
              items: page.items.map((row) => ({
                id: row.id,
                name:
                  '#' +
                  row.id +
                  ' · ' +
                  this.i18n.instant('commissions.fields.orderId') +
                  ' #' +
                  row.order_id,
              })),
            },
        ),
      );
  };

  get sourceScope(): string {
    const { vendor_id, currency_id } = this.form.getRawValue();
    return vendor_id + ':' + currency_id;
  }

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CommissionsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly submitState = createAsyncFormSubmit();
  private readonly adjustmentAttempts = new Map<string, string>();

  readonly permissions = COMMISSION_PERMISSIONS;

  /** The toolbar's create control, mirrored into the empty state only when it is granted. */
  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.adjust)
      ? this.i18n.instant('commissions.adjustments.actions.create')
      : null,
  );
  readonly pageSizeOptions = COMMISSION_PAGE_SIZE_OPTIONS;
  readonly writableTypes = MANUAL_COMMISSION_ADJUSTMENT_TYPES;
  readonly reasonMaxLength = COMMISSION_REASON_MAX_LENGTH;

  private list!: ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.codeFor(id) ?? `#${id}`;

  readonly vendorSource: EntitySelectSource = this.vendors.pickerSource;

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly columns = translatedComputed(() =>
    adjustmentColumns(this.i18n, this.locale, this.currencyCode),
  );
  readonly filterDefinitions = translatedComputed(() => adjustmentFilters(this.i18n));
  readonly typeLabels = translatedComputed(() => adjustmentTypeLabels(this.i18n));
  readonly typeVariant = adjustmentTypeVariant;

  readonly formOpen = signal(false);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly form = this.fb.group({
    vendor_id: this.fb.control<number | null>(null, Validators.required),
    currency_id: this.fb.control<number | null>(null, Validators.required),
    amount: ['', [Validators.required, Validators.pattern(COMMISSION_SIGNED_MONEY_PATTERN)]],
    type: this.fb.control<CommissionAdjustmentType>(
      CommissionAdjustmentType.CORRECTION,
      Validators.required,
    ),
    // Required in practice for every type this form can send.
    reason: ['', [Validators.required, Validators.maxLength(COMMISSION_REASON_MAX_LENGTH)]],
    order_id: this.fb.control<number | null>(null, Validators.min(1)),
    order_item_id: this.fb.control<number | null>(null, Validators.min(1)),
    order_item_commission_id: this.fb.control<number | null>(null, Validators.min(1)),
  });

  ngOnInit(): void {
    this.list = new ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>(
      {
        filters: COMMISSION_ADJUSTMENT_FILTER_SPEC,
        fetch: (query) => this.api.listAdjustments(query),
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

  currencyText(id: number): string {
    return this.currencyCode(id);
  }

  isNegative(row: CommissionAdjustment): boolean {
    return this.vendorBalanceEffect(row).startsWith('-');
  }

  openForm(): void {
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.submitState.busy()) {
      return;
    }
    this.formOpen.set(false);
    this.form.reset({
      vendor_id: null,
      currency_id: null,
      amount: '',
      type: CommissionAdjustmentType.CORRECTION,
      reason: '',
      order_id: null,
      order_item_id: null,
      order_item_commission_id: null,
    });
    this.submitState.setFormError(null);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const amount = raw.amount.trim();

    // `not_in:0,0.00,-0.00` — a zero adjustment says nothing and is refused.
    if (/^-?0*(\.0*)?$/.test(amount)) {
      this.submitState.finish();
      this.submitState.setFormError('commissions.adjustments.errors.amountNonZero');
      return;
    }

    const [whole = '', fraction = ''] = amount.split('.');
    const payload = {
      vendor_id: raw.vendor_id as number,
      currency_id: raw.currency_id as number,
      amount: `${whole.replace(/^(-?)0+(?=\d)/, '$1')}.${fraction.padEnd(2, '0')}`,
      type: raw.type,
      reason: raw.reason.trim(),
      order_id: raw.order_item_commission_id !== null ? null : raw.order_id,
      order_item_id: raw.order_item_commission_id !== null ? null : raw.order_item_id,
      ...(raw.order_item_commission_id !== null && {
        order_item_commission_id: raw.order_item_commission_id,
      }),
    };
    const signature = JSON.stringify(payload);
    const key = this.adjustmentAttempts.get(signature) ?? newIdempotencyKey();
    this.adjustmentAttempts.set(signature, key);

    this.api
      .createAdjustment({ ...payload, idempotency_key: key }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adjustmentAttempts.delete(signature);
          this.submitState.finish();
          this.toast.success('commissions.adjustments.created');
          this.closeForm();
          this.list.retry();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  vendorBalanceEffect(row: CommissionAdjustment): string {
    const amount = row.amount.trim();
    const reversal =
      row.type === CommissionAdjustmentType.REFUND || row.type === CommissionAdjustmentType.RETURN;
    if (!reversal || !/[1-9]/.test(amount)) return amount;
    return amount.startsWith('-') ? amount.slice(1) : '-' + amount;
  }
}
