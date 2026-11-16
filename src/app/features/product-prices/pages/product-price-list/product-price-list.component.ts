import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { ProductPrice } from '@domain/models/pricing.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { PRODUCT_PRICE_PERMISSIONS } from '../../product-prices.permissions';
import {
  PRODUCT_PRICE_FILTER_SPEC,
  PRODUCT_PRICE_PAGE_SIZE_OPTIONS,
  PRODUCT_PRICE_SORTABLE_COLUMNS,
  ProductPriceFilters,
} from '../../models/product-price-filters.model';
import { ProductPricesApiService } from '../../services/product-prices-api.service';
import {
  priceWindowLabel,
  productPriceColumns,
  productPriceFilters,
  productPriceStatusLabels,
} from '../product-price-list-view';

/**
 * Price rules the store owns.
 *
 * The index is scoped server-side to `vendor_id IS NULL`, so a marketplace
 * store sees its own rules and never a vendor's. Nothing here says "yours"
 * because everything here is.
 */
@Component({
  selector: 'app-product-price-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './product-price-list.component.html',
  styleUrl: './product-price-list.component.scss',
})
export class ProductPriceListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ProductPricesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PRODUCT_PRICE_PERMISSIONS;
  readonly sortableColumns = PRODUCT_PRICE_SORTABLE_COLUMNS;
  readonly pageSizeOptions = PRODUCT_PRICE_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<ProductPrice, ProductPriceFilters>;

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
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => productPriceColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => productPriceFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => productPriceStatusLabels(this.i18n));

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('productPrices.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<ProductPrice, ProductPriceFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: PRODUCT_PRICE_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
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

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/product-prices/new']);
  }

  editLink(row: ProductPrice): (string | number)[] {
    return ['/product-prices', row.id, 'edit'];
  }

  window(row: ProductPrice): string {
    return priceWindowLabel(row, this.i18n, this.locale);
  }

  confirmDelete(row: ProductPrice): void {
    this.confirm.run(
      {
        title: 'productPrices.delete.title',
        body: 'productPrices.delete.prompt',
        bodyParams: { sku: row.variant?.sku ?? `#${row.variant_id}` },
        confirmLabel: 'productPrices.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(row.id),
      {
        success: 'productPrices.delete.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('productPrices.delete.notFound');
            this.list.reload();
            return true;
          }
          return false;
        },
      },
    );
  }
}
