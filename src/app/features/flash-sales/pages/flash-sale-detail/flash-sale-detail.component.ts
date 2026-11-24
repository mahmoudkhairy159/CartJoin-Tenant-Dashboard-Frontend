import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { MatMenuModule } from '@angular/material/menu';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  FlashSale,
  FlashSaleProduct,
  canActivateFlashSale,
  canCancelFlashSale,
  canEndFlashSale,
} from '@domain/models/flash-sale.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FlashSaleOperationsComponent } from './flash-sale-operations.component';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import {
  flashSaleProductColumns,
  flashSaleStatusLabels,
  flashSaleStatusVariant,
  saleProductStatusLabels,
  stockLabel,
} from '../flash-sale-views';

/** `decimal` price — two places, carried as a string so no float touches money. */
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * One flash sale: its window, and the variants it discounts.
 *
 * The products tab fetches for itself — the route is nested under the sale,
 * so the shared related-list machinery cannot serve it, and a second
 * `ListPageController` would fight the page over the same query params.
 *
 * **A product line is removed by `variant_id`**, which is what the route
 * expects; the line's own `id` is never a path segment here.
 */
@Component({
  selector: 'app-flash-sale-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
    PlanActionStatusComponent,
    LifecycleCardComponent,
    RelativeDateComponent,
    RowActionComponent,
    MatMenuModule,
    VariantPickerComponent,
    FlashSaleOperationsComponent,
    MoneyPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatCheckboxModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './flash-sale-detail.component.html',
  styleUrl: './flash-sale-detail.component.scss',
})
export class FlashSaleDetailComponent {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  readonly canReadProduct = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, PRODUCT_PERMISSIONS.show),
  );
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FlashSalesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private productsRead?: Subscription;
  private readonly confirm = createConfirmAction();

  readonly permissions = FLASH_SALE_PERMISSIONS;
  readonly canActivate = canActivateFlashSale;
  readonly canEnd = canEndFlashSale;
  readonly canCancel = canCancelFlashSale;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<FlashSale | null>(null);
  readonly enrollmentsEditable = computed(() => !['ended', 'cancelled', 'archived'].includes(this.record()?.phase ?? ''));
  /**
   * A refetch of a flash sale already on screen. Kept apart from `status`, which
   * would swap the whole page for a loading block and throw the operator back
   * to the top after every action.
   */
  readonly refreshing = signal(false);
  readonly saleId = signal<number | null>(null);

  readonly productStatus = signal<PageStatus>('loading');
  readonly productError = signal('errors.generic');
  readonly productPage = signal<Paginated<FlashSaleProduct> | null>(null);
  private readonly productPageNumber = signal(1);
  readonly addError = signal<string | null>(null);
  readonly adding = signal(false);
  readonly editingVariant = signal<number | null>(null);
  readonly productAccessAction = (): string | null => {
    const input = this.addForm.getRawValue();
    const editing = this.editingVariant();
    if (editing !== null && !input.is_active) return null;
    if (!this.record()?.published_at || !input.is_active) return 'tenant.flash-sales.create';

    const current = this.productPage()?.items.find((row) => row.variant_id === editing);
    const previousPrice = cents(current?.sale_price ?? '');
    const nextPrice = cents(input.sale_price);
    const expands = !current || !current.is_active || current.archived_at
      || (nextPrice !== null && previousPrice !== null && nextPrice < previousPrice)
      || raisesLimit(current.stock_limit, input.stock_limit)
      || raisesLimit(current.per_buyer_limit ?? null, input.per_buyer_limit);
    return expands ? 'tenant.flash-sales.expand' : 'tenant.flash-sales.create';
  };
  readonly productAccessReason = (): string | undefined => {
    const action = this.productAccessAction();
    return action ? this.access.reason(action) : undefined;
  };

  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly productColumns = translatedComputed(() => flashSaleProductColumns(this.i18n));
  readonly productStatusLabels = translatedComputed(() => saleProductStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('flashSales.emptyValue'));
  readonly statusVariant = flashSaleStatusVariant;

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'products',
      labelKey: 'flashSaleProducts.title',
      icon: 'ri-shopping-bag-3-line',
      count: this.productPage()?.pagination.total ?? null,
    },
  ]);

  readonly addForm = this.fb.group({
    variant_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    sale_price: ['', [Validators.required, Validators.pattern(DECIMAL_PATTERN)]],
    stock_limit: this.fb.control<number | null>(null, Validators.min(1)),
    is_active: this.fb.control(true),
    per_buyer_limit: this.fb.control<number | null>(null, Validators.min(1)),
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.saleId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.saleId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/flash-sales']);
  }

  editLink(record: FlashSale): (string | number)[] {
    return ['/flash-sales', record.id, 'edit'];
  }

  stockText(product: FlashSaleProduct): string {
    return stockLabel(this.i18n, product);
  }

  // ------------------------------------------------------------------
  // Lifecycle
  // ------------------------------------------------------------------

  confirmActivate(record: FlashSale): void {
    if (this.access.reason('tenant.flash-sales.publish')) return;
    this.runLifecycle(record, 'activate', () => this.api.activate(record.id));
  }

  confirmEnd(record: FlashSale): void {
    this.runLifecycle(record, 'end', () => this.api.end(record.id));
  }

  confirmCancel(record: FlashSale): void {
    this.runLifecycle(record, 'cancel', () => this.api.cancel(record.id));
  }

  confirmDelete(record: FlashSale): void {
    this.confirm.run(
      {
        title: 'flashSales.delete.title',
        body: 'flashSales.delete.prompt',
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: 'flashSales.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'flashSales.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  // ------------------------------------------------------------------
  // Products — own paging, because the route is nested
  // ------------------------------------------------------------------

  applyProductPage(event: { page: number; per_page: number }): void {
    this.productPageNumber.set(event.page);
    this.loadProducts();
  }

  retryProducts(): void {
    this.loadProducts();
  }

  editProduct(row: FlashSaleProduct): void {
    this.editingVariant.set(row.variant_id);
    this.addError.set(null);
    this.addForm.reset({
      variant_id: row.variant_id,
      sale_price: row.sale_price,
      stock_limit: row.stock_limit,
      is_active: row.is_active,
      per_buyer_limit: row.per_buyer_limit ?? null,
    });
  }

  resetProductForm(): void {
    this.editingVariant.set(null);
    this.addForm.reset({
      variant_id: null,
      sale_price: '',
      stock_limit: null,
      is_active: true,
      per_buyer_limit: null,
    });
  }

  addProduct(): void {
    const id = this.saleId();
    if (id === null || this.adding() || this.productAccessReason()) {
      return;
    }

    this.addForm.markAllAsTouched();
    if (this.addForm.invalid) {
      this.addError.set('flashSaleProducts.add.invalid');
      return;
    }

    this.addError.set(null);
    this.adding.set(true);

    const raw = this.addForm.getRawValue();
    const editing = this.editingVariant();
    const fields = {
      sale_price: raw.sale_price,
      stock_limit: raw.stock_limit,
      per_buyer_limit: raw.per_buyer_limit,
      is_active: raw.is_active ? 1 as const : 0 as const,
    };
    const request = editing === null
      ? this.api.addProduct(id, { variant_id: raw.variant_id as number, ...fields }, formWriteOptions())
      : this.api.updateProduct(id, editing, fields, formWriteOptions());
    request.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adding.set(false);
          this.resetProductForm();
          this.toast.success(editing === null ? 'flashSaleProducts.add.success' : 'flashOperations.updated');
          this.loadProducts();
        },
        error: (error: ApiError) => {
          this.adding.set(false);
          const reason = planErrorKey(error);
          if (reason) this.access.refresh();
          this.addError.set(reason ?? (error.message || 'errors.generic'));
        },
      });
  }

  /** The route takes the **variant** id, not the line's own id. */
  confirmRemoveProduct(product: FlashSaleProduct): void {
    const id = this.saleId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'flashSaleProducts.remove.title',
        body: 'flashSaleProducts.remove.prompt',
        bodyParams: { variant: `#${product.variant_id}` },
        confirmLabel: 'flashSaleProducts.actions.remove',
        destructive: true,
      },
      () => this.api.removeProduct(id, product.variant_id),
      {
        success: 'flashSaleProducts.remove.success',
        onSuccess: () => this.loadProducts(),
      },
    );
  }

  private loadProducts(): void {
    const id = this.saleId();
    if (id === null) {
      return;
    }

    this.productsRead?.unsubscribe();
    this.productStatus.set('loading');
    this.productsRead = this.api
      .listProducts(id, { page: this.productPageNumber() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.productPage.set(page ?? null);
          this.productStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.productError.set(error.message || 'errors.generic');
          this.productStatus.set('error');
        },
      });
  }

  /**
   * ⚠️ An invalid transition arrives as **404**, not 422: the service throws a
   * plain `Exception` and the controller sends every exception through its
   * not-found handler. So a refusal is reported as "no longer available" and
   * the record is re-read, rather than claiming the sale is missing.
   */
  private runLifecycle(
    record: FlashSale,
    action: 'activate' | 'end' | 'cancel',
    call: () => ReturnType<FlashSalesApiService['activate']>,
  ): void {
    this.confirm.run(
      {
        title: `flashSales.${action}.title`,
        body: `flashSales.${action}.prompt`,
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: `flashSales.actions.${action}`,
        destructive: action === 'cancel',
      },
      call,
      {
        success: `flashSales.${action}.success`,
        onSuccess: () => this.reload(),
        onError: (error) => {
          const reason = planErrorKey(error);
          if (reason) {
            this.access.refresh();
            this.toast.error(reason);
            return true;
          }
          if (error.statusCode === 404) {
            this.toast.info('flashSales.lifecycle.unavailable');
            this.reload();
            return true;
          }
          return false;
        },
      },
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('flashSales.delete.notFound');
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    this.recordRead?.unsubscribe();

    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.record() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showRecord(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (sale) => {
          if (!sale) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(sale);
          this.status.set('ready');
          // Reading the product list is the same grant as reading the sale, so
          // there is no separate permission to check before fetching it.
          this.loadProducts();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}

function cents(price: string): bigint | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(price)) return null;
  const [whole, fraction = ''] = price.split('.');
  return BigInt(whole + fraction.padEnd(2, '0'));
}

function raisesLimit(previous: number | null, next: number | null): boolean {
  return previous !== null && (next === null || next > previous);
}
