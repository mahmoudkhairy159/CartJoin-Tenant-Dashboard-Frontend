import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { Product } from '@domain/models/product.model';
import { BrandsApiService } from '@features/brands/services/brands-api.service';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { MatDialog } from '@angular/material/dialog';
import { ListPageController } from '@shared/utils/list-page';
import {
  ExportButtonComponent,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import {
  PRODUCT_FILTER_SPEC,
  PRODUCT_SORTABLE_COLUMNS,
  ProductFilters,
  ProductListQuery,
} from '../../models/product-filters.model';
import { ProductsApiService } from '../../services/products-api.service';
import {
  productColumns,
  productFilters,
  productSortDefinition,
  productStatusLabels,
  productTypeLabels,
} from '../product-list-view';

@Component({
  selector: 'app-product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    ExportButtonComponent,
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
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss',
})
export class ProductListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(ProductsApiService);
  private readonly brandsApi = inject(BrandsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = PRODUCT_PERMISSIONS;
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<Product, ProductFilters>;

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => productSortDefinition(this.i18n));
  readonly columns = translatedComputed(() => productColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() =>
    productFilters(this.i18n, {
      // Brands have no dropdown route on this guard, so the picker reads the
      // list and projects it — see `BrandsApiService.optionsSource`.
      brand: (query) =>
        this.brandsApi.optionsSource({ search: query.search, per_page: query.per_page }),
      category: (query) =>
        this.categoriesApi.dropdown({ search: query.search, per_page: query.per_page }),
    }),
  );
  /**
   * Products are the one catalog resource with an export on this guard, and it
   * is the synchronous flavour: `GET .../export` streams the file, so there is
   * no job to poll.
   */
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, PRODUCT_PERMISSIONS.create)
      ? this.i18n.instant('products.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Product, ProductFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: PRODUCT_FILTER_SPEC,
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
    void this.router.navigate(['/products/new']);
  }

  detailLink(row: Product): (string | number)[] {
    return ['/products', row.id];
  }

  editLink(row: Product): (string | number)[] {
    return ['/products', row.id, 'edit'];
  }

  /** Hard delete, no restore — the dialog copy says "permanently". */
  confirmDelete(row: Product): void {
    const data: ConfirmDialogData = {
      title: 'products.delete.title',
      body: 'products.delete.prompt',
      bodyParams: { name: row.name ?? `#${row.id}` },
      confirmLabel: 'products.actions.delete',
      destructive: true,
    };

    this.confirm.run(data, () => this.api.destroy(row.id), {
      success: 'products.delete.success',
      onSuccess: () => this.list.reload(),
      onError: (error) => {
        if (error.statusCode === 404) {
          this.toast.info('products.delete.notFound');
          this.list.reload();
          return true;
        }
        return false;
      },
    });
  }

  readonly sortableColumns = PRODUCT_SORTABLE_COLUMNS;
}
