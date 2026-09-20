import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
} from '@angular/core';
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
import { FaqCategory } from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createFaqActions } from '../../faq-actions';
import {
  FAQ_CATEGORY_FILTER_SPEC,
  FAQ_CATEGORY_SORTABLE_COLUMNS,
  FAQ_PAGE_SIZE_OPTIONS,
  FaqCategoryFilters,
} from '../../models/faq-filters.model';
import { FaqCategoriesApiService } from '../../services/faqs-api.service';
import { FAQ_CATEGORY_PERMISSIONS } from '../../faqs.permissions';

/**
 * The groups FAQs are filed under.
 *
 * `faqs_count` is present only when the list was asked to count, so the column
 * renders a dash rather than a zero when the field is absent — a zero would
 * claim the category is empty when the API simply did not say.
 *
 * The slug is derived server-side from the name and is never submitted.
 */
@Component({
  selector: 'app-faq-category-list',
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
    EntityCardComponent,
    FilterBarComponent,
    HasPermissionDirective,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './faq-category-list.component.html',
  styleUrl: './faq-category-list.component.scss',
})
export class FaqCategoryListComponent implements OnInit {
  private readonly api = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  private readonly actions = createFaqActions('faqCategories', {
    destroy: (id) => this.api.destroy(id),
    toggleActive: (id) => this.api.toggleActive(id),
  });

  readonly permissions = FAQ_CATEGORY_PERMISSIONS;
  readonly pageSizeOptions = FAQ_PAGE_SIZE_OPTIONS;
  readonly togglingId = this.actions.togglingId;

  private list!: ListPageController<FaqCategory, FaqCategoryFilters>;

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
  get sortState() {
    return this.list.sortState;
  }

  readonly sortableColumns = FAQ_CATEGORY_SORTABLE_COLUMNS;

  readonly columns = translatedComputed<readonly DataTableColumn<FaqCategory>[]>(() => {
    const dash = this.i18n.instant('faqs.emptyValue');

    return [
      { key: 'name', header: this.i18n.instant('faqCategories.columns.name') },
      {
        key: 'slug',
        header: this.i18n.instant('faqCategories.columns.slug'),
        cell: (row) => row.slug ?? dash,
      },
      {
        // Absent unless the list counted them; a dash says "not reported".
        key: 'faqs_count',
        header: this.i18n.instant('faqCategories.columns.faqs'),
        cell: (row) => row.faqs_count ?? dash,
        align: 'end',
      },
      {
        key: 'sort_order',
        header: this.i18n.instant('faqCategories.columns.order'),
        cell: (row) => row.sort_order ?? dash,
        align: 'end',
      },
      { key: 'is_active', header: this.i18n.instant('faqCategories.columns.status') },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'isActive',
      label: this.i18n.instant('faqCategories.filters.status'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the API service splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'text',
      key: 'dateRange',
      label: this.i18n.instant('faqCategories.filters.dateRange'),
      placeholder: this.i18n.instant('faqCategories.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ]);

  readonly statusLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  /**
   * The name cell links to the **editor** — `createCrudRoutes` gives this
   * resource no detail route, so `:id/edit` is the record's only page. That
   * route is guarded by `update` while the list only needs `show`, so a
   * read-only role must read the name as text rather than follow a link the
   * route guard would refuse.
   */
  readonly canEdit = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.update),
  );

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('faqCategories.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<FaqCategory, FaqCategoryFilters>(
      {
        filters: FAQ_CATEGORY_FILTER_SPEC,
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

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/faq-categories/new']);
  }

  editLink(row: FaqCategory): (string | number)[] {
    // `createCrudRoutes` puts the editor at `:id/edit`; `:id` is the detail
    // route, which this feature does not declare.
    return ['/faq-categories', row.id, 'edit'];
  }

  confirmDelete(row: FaqCategory): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.name },
      { onSuccess: () => this.list.retry() },
    );
  }

  toggleActive(row: FaqCategory): void {
    this.actions.toggleActive(
      { id: row.id, label: row.name },
      { onSuccess: () => this.list.retry() },
    );
  }
}
