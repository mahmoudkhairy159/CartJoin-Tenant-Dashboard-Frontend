import { BulkPublishDialogComponent } from './bulk-publish-dialog.component';
import { SelectionModel } from '@angular/cdk/collections';
import { downloadBlob } from '@shared/utils/download-blob';
import { SavedViewsComponent, type SavedListView } from '@cartjoin/dashboard-core/saved-views';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  linkedSignal,
  signal,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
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
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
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
} from '../../models/product-filters.model';
import { ProductsApiService } from '../../services/products-api.service';
import {
  productColumns,
  productFilters,
  productSortDefinition,
  productStatusLabels,
  productTypeLabels,
} from '../product-list-view';
import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';

@Component({
  selector: 'app-product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MediaCellComponent,
    SavedViewsComponent,
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    PlanActionStatusComponent,
    ExportButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    HasPermissionDirective,
    ListPageComponent,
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
  private readonly filterBar = viewChild(FilterBarComponent);
  readonly access = inject(TenantFeatureAccessStore);
  readonly downloadingSelection = signal(false);
  readonly selectedExportError = signal('');

  readonly savedViewScope = computed(() => {
    const actor = this.session.tenantAdmin();
    if (!actor) return null;
    const tenant = actor.tenant_id;
    return tenant ? `tenant.products.${actor.id}.${tenant}` : null;
  });
  readonly savedViewLabels = translatedComputed(() => ({
    views: this.i18n.instant('savedViews.views'),
    name: this.i18n.instant('savedViews.name'),
    save: this.i18n.instant('savedViews.save'),
    remove: this.i18n.instant('savedViews.remove'),
    unavailable: this.i18n.instant('savedViews.unavailable'),
  }));
  readonly captureSavedViewFilters = (): FilterBarQuery =>
    this.filterBar()?.currentQuery() ?? this.filterQuery();

  restoreView(view: SavedListView): void {
    this.filterBar()?.cancelPendingSearch();
    const sort =
      view.sort && this.sortableColumns.some((field) => field === view.sort?.field)
        ? view.sort
        : null;
    this.list.applyFilters(view.filters, sort);
  }

  readonly selectedIds = linkedSignal(() => {
    this.page();
    return new SelectionModel<number>(true);
  });
  private readonly selectionVersion = linkedSignal(() => {
    this.selectedIds();
    return 0;
  });
  readonly selectedCount = computed(() => {
    this.selectionVersion();
    return this.selectedIds().selected.length;
  });

  toggleSelection(id: number): void {
    this.selectedIds().toggle(id);
    this.selectionVersion.update((version) => version + 1);
  }

  togglePage(): void {
    const rows = this.page()?.items ?? [];
    const selection = this.selectedIds();
    if (rows.every((row) => selection.isSelected(row.id))) selection.clear();
    else selection.select(...rows.map((row) => row.id));
    this.selectionVersion.update((version) => version + 1);
  }

  readonly selectionPermissions = [
    PRODUCT_PERMISSIONS.publish,
    PRODUCT_PERMISSIONS.export,
  ] as const;
  readonly canExportSelected = computed(() => {
    const role = this.session.tenantAdmin()?.role;
    return (
      this.permissions.isAuthoritative(role) &&
      this.permissions.has(role, PRODUCT_PERMISSIONS.export)
    );
  });

  reviewSelected(): void {
    if (
      this.status() !== 'ready' ||
      this.access.reason('tenant.catalog.publish') ||
      !this.permissions.has(this.session.tenantAdmin()?.role, PRODUCT_PERMISSIONS.publish)
    )
      return;
    const products = (this.page()?.items ?? []).filter((row) =>
      this.selectedIds().isSelected(row.id),
    );
    if (!products.length) return;
    this.dialog
      .open(BulkPublishDialogComponent, {
        data: products,
        panelClass: 'app-bulk-review-panel',
        width: '42rem',
        maxWidth: 'calc(100vw - 2 * var(--appSpace3))',
        maxHeight: 'calc(100dvh - 2 * var(--appSpace3))',
        direction: this.i18n.direction(),
        autoFocus: 'dialog',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.retry());
  }

  exportSelected(): void {
    if (this.status() !== 'ready' || !this.canExportSelected() || this.access.reason('tenant.catalog.export') || this.downloadingSelection()) return;
    const ids = this.selectedIds().selected;
    if (!ids.length || ids.length > 100) return;
    const scope = this.access.scope();
    this.downloadingSelection.set(true);
    this.selectedExportError.set('');
    this.api.exportSelection(ids).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (file) => {
        this.downloadingSelection.set(false);
        if (scope === this.access.scope()) downloadBlob(file, 'selected-products.xlsx');
      },
      error: (error: ApiError) => {
        this.downloadingSelection.set(false);
        if (scope === this.access.scope()) this.selectedExportError.set(planErrorKey(error) ?? error.message);
      },
    });
  }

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
      brand: this.brandsApi.pickerSource,
      category: this.categoriesApi.pickerSource,
    }),
  );
  /**
   * Products are the one catalog resource with an export on this guard, and it
   * is the synchronous flavour: `GET .../export` streams the file, so there is
   * no job to poll.
   */
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, PRODUCT_PERMISSIONS.create) && !this.access.reason('tenant.catalog.create')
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
    if (!this.access.reason('tenant.catalog.create')) void this.router.navigate(['/products/new']);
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
      onSuccess: () => { this.access.refresh(); this.list.reload(); },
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
