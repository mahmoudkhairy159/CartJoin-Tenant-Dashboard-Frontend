import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { finalize } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Faq } from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createFaqActions } from '../../faq-actions';
import { FAQ_FILTER_SPEC, FAQ_PAGE_SIZE_OPTIONS, FaqFilters } from '../../models/faq-filters.model';
import { FaqCategoriesApiService, FaqsApiService } from '../../services/faqs-api.service';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';

/**
 * The store's questions. Reordering loads every FAQ in the workspace in its
 * current stored order before allowing changes.
 */
@Component({
  selector: 'app-faq-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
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
    PaginatorComponent,
    StatusChipComponent,
  ],
  templateUrl: './faq-list.component.html',
  styleUrl: './faq-list.component.scss',
})
export class FaqListComponent implements OnInit {
  private readonly api = inject(FaqsApiService);
  private readonly categories = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  private readonly actions = createFaqActions('faqs', {
    destroy: (id) => this.api.destroy(id),
    setActive: (id, active) => this.api.setActive(id, active),
  });

  readonly permissions = FAQ_PERMISSIONS;
  readonly pageSizeOptions = FAQ_PAGE_SIZE_OPTIONS;
  readonly togglingId = this.actions.togglingId;

  private list!: ListPageController<Faq, FaqFilters>;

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

  private readonly categorySource: EntitySelectSource = (query) =>
    this.categories.optionsSource({ search: query.search, per_page: query.per_page });

  readonly columns = translatedComputed<readonly DataTableColumn<Faq>[]>(() => {
    const dash = this.i18n.instant('faqs.emptyValue');

    return [
      {
        // The headline cell is the record link: `:id` is guarded by `show`,
        // the same key this list already needs, so it never dead-ends.
        reference: (row) => ({ type: 'faq' as const, id: row.id }),
        key: 'question',
        header: this.i18n.instant('faqs.columns.question'),
      },
      {
        // The resource carries only the id — `Tenant\Faq\FaqResource` does not
        // re-expose the eager-loaded category — so the cell links the id.
        reference: (row) => ({ type: 'faq-category' as const, id: row.faq_category_id }),
        key: 'faq_category_id',
        header: this.i18n.instant('faqs.columns.category'),
        cell: (row) =>
          row.faq_category_id !== null
            ? row.faq_category?.name ||
              `${this.i18n.instant('relationships.category')} #${row.faq_category_id}`
            : dash,
      },
      {
        key: 'sort_order',
        header: this.i18n.instant('faqs.columns.order'),
        cell: (row) => row.sort_order ?? dash,
        align: 'end',
      },
      { key: 'is_active', header: this.i18n.instant('faqs.columns.status') },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'isActive',
      label: this.i18n.instant('faqs.filters.status'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      kind: 'entity',
      key: 'faqCategoryId',
      label: this.i18n.instant('faqs.filters.category'),
      source: this.categorySource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the API service splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'date-range',
      key: 'dateRange',
      label: this.i18n.instant('faqs.filters.dateRange'),
    },
  ]);

  readonly statusLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('faqs.actions.create')
      : null,
  );

  /** The working order while a drag session is open; null when idle. */
  readonly draftOrder = signal<readonly Faq[] | null>(null);
  readonly reordering = signal(false);
  readonly loadingOrder = signal(false);

  ngOnInit(): void {
    this.list = new ListPageController<Faq, FaqFilters>(
      {
        filters: FAQ_FILTER_SPEC,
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

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/faqs/new']);
  }

  editLink(row: Faq): (string | number)[] {
    // `createCrudRoutes` puts the editor at `:id/edit`; `:id` is the detail
    // route, which this feature does not declare.
    return ['/faqs', row.id, 'edit'];
  }

  /** The rows currently on screen: the draft order if one is open, else the page. */
  rows(): readonly Faq[] {
    return this.draftOrder() ?? this.page()?.items ?? [];
  }

  startReorder(): void {
    if (this.loadingOrder() || this.draftOrder()) return;
    this.loadingOrder.set(true);
    this.api
      .listForReorder()
      .pipe(
        finalize(() => this.loadingOrder.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => this.draftOrder.set(items.length ? items : null),
        error: () => undefined,
      });
  }

  cancelReorder(): void {
    this.draftOrder.set(null);
  }

  isFirst(row: Faq): boolean {
    return this.rows()[0]?.id === row.id;
  }

  isLast(row: Faq): boolean {
    const rows = this.rows();
    return rows[rows.length - 1]?.id === row.id;
  }

  /**
   * Moves one row within the draft; the API has no per-row position call, so
   * the whole order is rebuilt and submitted at once.
   *
   * The index comes from the row rather than the template: `data-table`'s cell
   * context carries the row only, which is the right contract for a table that
   * also renders as stacked cards on mobile.
   */
  move(row: Faq, delta: number): void {
    const current = this.draftOrder();
    if (!current) {
      return;
    }

    const index = current.findIndex((faq) => faq.id === row.id);
    if (index < 0) {
      return;
    }

    const target = index + delta;
    if (target < 0 || target >= current.length) {
      return;
    }

    const next = [...current];
    const [moved] = next.splice(index, 1);
    if (moved) {
      next.splice(target, 0, moved);
    }
    this.draftOrder.set(next);
  }

  saveOrder(): void {
    const draft = this.draftOrder();
    if (!draft || this.reordering()) {
      return;
    }

    this.reordering.set(true);
    this.api
      .reorder({ ids: draft.map((faq) => faq.id) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.reordering.set(false);
          this.draftOrder.set(null);
          this.list.retry();
        },
        error: () => {
          // The toast is raised by the error interceptor; the draft is kept so
          // the operator does not lose the arrangement they just built.
          this.reordering.set(false);
        },
      });
  }

  confirmDelete(row: Faq): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.question },
      { onSuccess: () => this.list.retry() },
    );
  }

  toggleActive(row: Faq): void {
    this.actions.toggleActive(
      { id: row.id, label: row.question, is_active: row.is_active },
      { onSuccess: () => this.list.retry() },
    );
  }
}
