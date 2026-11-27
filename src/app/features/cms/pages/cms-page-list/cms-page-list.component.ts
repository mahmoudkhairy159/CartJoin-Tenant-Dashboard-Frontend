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
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage, cmsPageTransitions } from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { createCmsActions } from '../../cms-actions';
import {
  CMS_PAGE_FILTER_SPEC,
  CMS_PAGE_SIZE_OPTIONS,
  CMS_PAGE_SORTABLE_COLUMNS,
  CmsPageFilters,
} from '../../models/cms-filters.model';
import { CMS_PAGE_PERMISSIONS } from '../../cms.permissions';
import { CmsPagesApiService } from '../../services/cms-api.service';
import { cmsPageStatusLabels, cmsPageStatusVariant } from '../cms-views';

/**
 * The tenant's CMS pages, with the lifecycle in the row.
 *
 * **Publishing is a different permission from editing** (`cms-pages.publish`
 * vs `.update`), so the transition controls gate separately from the edit link
 * — a drafting editor sees the page and can change it without being offered
 * the button that puts it live.
 *
 * Only the moves `CmsPageStatus::allowedTransitions()` permits are offered:
 * the server answers an illegal one with 422, and an unusable button is worse
 * than no button. `publish` and `archive` are the shorthand routes; the way
 * back from archived to draft exists only on `PATCH /status`.
 *
 * None of the three answers the updated page, so each success refetches.
 */
@Component({
  selector: 'app-cms-page-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './cms-page-list.component.html',
  styleUrl: './cms-page-list.component.scss',
})
export class CmsPageListComponent implements OnInit {
  private readonly api = inject(CmsPagesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private readonly actions = createCmsActions('cmsPages', {
    destroy: (id) => this.api.destroy(id),
  });

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly pageSizeOptions = CMS_PAGE_SIZE_OPTIONS;
  readonly statusVariant = cmsPageStatusVariant;

  private list!: ListPageController<CmsPage, CmsPageFilters>;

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

  readonly sortableColumns = CMS_PAGE_SORTABLE_COLUMNS;

  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('cmsPages.emptyValue'));
  readonly hasRowActions = computed(() => {
    const role = this.session.tenantAdmin()?.role;
    return [this.permissions.update, this.permissions.publish, this.permissions.destroy].some(
      (key) => this.permissionService.has(role, key),
    );
  });

  readonly columns = translatedComputed<readonly DataTableColumn<CmsPage>[]>(() => {
    const dash = this.i18n.instant('cmsPages.emptyValue');

    return [
      {
        // The headline cell is the record link: `:id` is guarded by `show`,
        // the same key this list already needs, so it never dead-ends.
        reference: (row) => ({ type: 'cms-page' as const, id: row.id }),
        key: 'title',
        header: this.i18n.instant('cmsPages.columns.title'),
      },
      {
        key: 'slug',
        header: this.i18n.instant('cmsPages.columns.slug'),
        cell: (row) => row.slug ?? dash,
      },
      { key: 'status', header: this.i18n.instant('cmsPages.columns.status') },
      {
        key: 'published_at',
        header: this.i18n.instant('cmsPages.columns.publishedAt'),
        cell: (row) => formatBackendUtcDateTime(row.published_at, this.locale, 'medium', dash),
      },
      {
        key: 'sort_order',
        header: this.i18n.instant('cmsPages.columns.order'),
        cell: (row) => row.sort_order ?? dash,
        align: 'end',
      },
      ...(this.hasRowActions()
        ? [
            {
              key: 'actions',
              header: this.i18n.instant('table.columns.actions'),
              align: 'end' as const,
            },
          ]
        : []),
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const labels = cmsPageStatusLabels(this.i18n);

    return [
      {
        key: 'status',
        label: this.i18n.instant('cmsPages.filters.status'),
        options: [
          { label: labels[CmsPageStatus.DRAFT] ?? '', value: CmsPageStatus.DRAFT },
          { label: labels[CmsPageStatus.PUBLISHED] ?? '', value: CmsPageStatus.PUBLISHED },
          { label: labels[CmsPageStatus.ARCHIVED] ?? '', value: CmsPageStatus.ARCHIVED },
        ],
      },
      {
        // `whereBetween('created_at', $dates)`. The URL carries the pair as one
        // `from,to` scalar and the API service splits it into the
        // `dateRange[0]`/`dateRange[1]` array Laravel requires.
        kind: 'date-range',
        key: 'dateRange',
        label: this.i18n.instant('cmsPages.filters.dateRange'),
      },
    ];
  });

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('cmsPages.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<CmsPage, CmsPageFilters>(
      {
        filters: CMS_PAGE_FILTER_SPEC,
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
    void this.router.navigate(['/cms/pages/new']);
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  editLink(row: CmsPage): (string | number)[] {
    // The row menu's editor link. The headline cell points at `:id` instead,
    // through the column's `reference`.
    return ['/cms/pages', row.id, 'edit'];
  }

  /** Whether this row may move to that status at all. */
  canPublish(row: CmsPage): boolean {
    return cmsPageTransitions(row.status).includes(CmsPageStatus.PUBLISHED);
  }

  canArchive(row: CmsPage): boolean {
    return cmsPageTransitions(row.status).includes(CmsPageStatus.ARCHIVED);
  }

  canRestore(row: CmsPage): boolean {
    return cmsPageTransitions(row.status).includes(CmsPageStatus.DRAFT);
  }

  publish(row: CmsPage): void {
    this.runTransition(row, 'publish', () => this.api.publish(row.id));
  }

  archive(row: CmsPage): void {
    this.runTransition(row, 'archive', () => this.api.archive(row.id));
  }

  /**
   * Archived → draft. There is no shorthand route for this one, so it goes
   * through the generic status endpoint with the target status in the body.
   */
  restoreToDraft(row: CmsPage): void {
    this.runTransition(row, 'restore', () =>
      this.api.transitionStatus(row.id, { status: CmsPageStatus.DRAFT }),
    );
  }

  confirmDelete(row: CmsPage): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.title ?? row.slug },
      { onSuccess: () => this.list.retry() },
    );
  }

  private runTransition(
    row: CmsPage,
    action: 'publish' | 'archive' | 'restore',
    request: () => ReturnType<CmsPagesApiService['publish']>,
  ): void {
    this.confirm.run(
      {
        title: `cmsPages.${action}.title`,
        body: `cmsPages.${action}.prompt`,
        bodyParams: { name: row.title ?? row.slug ?? `#${row.id}` },
        confirmLabel: `cmsPages.${action}.confirm`,
        // Archiving takes live content down, which is the destructive one.
        destructive: action === 'archive',
      },
      request,
      {
        success: `cmsPages.${action}.success`,
        // The transition answers a message, not the page, so the list refetches.
        onSuccess: () => this.list.retry(),
      },
    );
  }
}
