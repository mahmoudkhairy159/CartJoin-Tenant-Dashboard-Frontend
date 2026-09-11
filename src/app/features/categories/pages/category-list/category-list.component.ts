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
  signal,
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
import { Category } from '@domain/models/category.model';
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
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createCategoryActions } from '../../category-actions';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';
import {
  CATEGORY_FILTER_SPEC,
  CATEGORY_SORTABLE_COLUMNS,
  CategoryFilters,
  CategoryListQuery,
} from '../../models/category-filters.model';
import { CategoriesApiService } from '../../services/categories-api.service';
import {
  categoryListColumns,
  categoryListFilters,
  categoryParentFilterSource,
  categorySortDefinition,
  categoryStatusLabels,
} from '../category-list-view';

@Component({
  selector: 'app-category-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './category-list.component.html',
  styleUrl: './category-list.component.scss',
})
export class CategoryListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = CATEGORY_PERMISSIONS;

  private readonly actions = createCategoryActions({
    destroy: (id) => this.api.destroy(id),
    toggleActive: (id) => this.api.toggleActive(id),
  });

  private list!: ListPageController<Category, CategoryFilters>;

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

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => categoryStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => categorySortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    categoryListColumns(this.i18n, this.locale),
  );
  readonly filterDefinitions = translatedComputed(() =>
    categoryListFilters(this.i18n, categoryParentFilterSource(this.api)),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, CATEGORY_PERMISSIONS.create)
      ? this.i18n.instant('categories.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Category, CategoryFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: CATEGORY_FILTER_SPEC,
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
    void this.router.navigate(['/categories/new'], {
    });
  }

  detailLink(row: Category): (string | number)[] {
    return ['/categories', row.id];
  }

  editLink(row: Category): (string | number)[] {
    return ['/categories', row.id, 'edit'];
  }

  confirmDelete(row: Category): void {
    this.actions.confirmDelete(row, {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  toggleActive(row: Category): void {
    this.actions.toggleActive(row, {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  readonly sortableColumns = CATEGORY_SORTABLE_COLUMNS;

  private handleMutationNotFound(error: { statusCode: number }): boolean {
    if (error.statusCode === 404) {
      this.toast.info('categories.delete.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
