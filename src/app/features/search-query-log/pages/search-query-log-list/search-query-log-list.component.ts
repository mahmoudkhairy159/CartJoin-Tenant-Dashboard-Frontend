import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SearchQueryLog, isZeroResultQuery } from '@domain/models/search-query-log.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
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
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import {
  SEARCH_QUERY_LOG_FILTER_SPEC,
  SearchQueryLogFilters,
} from '../../models/search-query-log-filters.model';
import { SearchAnalytics, SearchQueryLogApiService } from '../../services/search-query-log-api.service';

@Component({
  selector: 'app-search-query-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HasPermissionDirective,
    RouterLink,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './search-query-log-list.component.html',
  styleUrl: './search-query-log-list.component.scss',
})
export class SearchQueryLogListComponent implements OnInit {
  private readonly api = inject(SearchQueryLogApiService);
  readonly analytics = signal<SearchAnalytics | undefined>(undefined);
  readonly analyticsLoading = signal(false);
  readonly analyticsError = signal(false);
  readonly analyticsExportQueued = signal(false);
  readonly analyticsExportPermission = 'reports.export' as const;

  queueAnalyticsExport(from: string, to: string): void {
    this.analyticsExportQueued.set(false);
    this.analyticsError.set(false);
    this.analyticsLoading.set(true);
    const params: Record<string, string | number> = {};
    if (from || to) {
      params['from'] = from;
      params['to'] = to;
    }
    this.api.exportAnalytics(params).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.analyticsLoading.set(false)),
    ).subscribe({
      next: (result) => this.analyticsExportQueued.set(Boolean(result?.job_id)),
      error: () => this.analyticsError.set(true),
    });
  }

  loadAnalytics(from: string, to: string, source: string): void {
    this.analytics.set(undefined);
    this.analyticsError.set(false);
    this.analyticsLoading.set(true);
    const params: Record<string, string | number> = {};
    if (from || to) {
      params['from'] = from;
      params['to'] = to;
    }
    if (source) {
      params['source'] = source;
    }
    this.api.analytics(params).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.analyticsLoading.set(false)),
    ).subscribe({
      next: (report) => this.analytics.set(report),
      error: () => this.analyticsError.set(true),
    });
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly isZeroResult = isZeroResultQuery;

  private list!: ListPageController<SearchQueryLog, SearchQueryLogFilters>;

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

  readonly dash = translatedComputed(() => this.i18n.instant('searchQueryLog.emptyValue'));

  readonly columns = translatedComputed<readonly DataTableColumn<SearchQueryLog>[]>(() => {
    const dash = this.i18n.instant('searchQueryLog.emptyValue');

    return [
      { key: 'query', header: this.i18n.instant('searchQueryLog.columns.query') },
      {
        key: 'result_count',
        header: this.i18n.instant('searchQueryLog.columns.results'),
        cell: (row) => row.result_count ?? dash,
        align: 'end',
      },
      {
        // The applied facets, summarised: the raw bag is shown on hover-free
        // text rather than as a viewer, because a log list of JSON is unreadable.
        key: 'filters',
        header: this.i18n.instant('searchQueryLog.columns.filters'),
        cell: (row) => describeFilters(row.filters, dash),
      },
      {
        key: 'created_at',
        header: this.i18n.instant('searchQueryLog.columns.when'),
        cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', dash),
      },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      // One option, not a toggle: the API has no "had results" branch.
      key: 'zeroResultsOnly',
      label: this.i18n.instant('searchQueryLog.filters.results'),
      options: [{ label: this.i18n.instant('searchQueryLog.filters.zeroOnly'), value: 1 }],
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the API service splits it into the
      // `dateRange[0]`/`dateRange[1]` array the controller and filter require.
      kind: 'date-range',
      key: 'dateRange',
      label: this.i18n.instant('searchQueryLog.filters.dateRange'),
    },
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<SearchQueryLog, SearchQueryLogFilters>(
      {
        filters: SEARCH_QUERY_LOG_FILTER_SPEC,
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

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }
}

/**
 * A one-line summary of the facets a search carried.
 *
 * `filters_json` is an untyped bag whose keys come from `ProductFilter`
 * (`categoryId`, `brandId`, `minPrice`, …). Rendering the keys and values
 * plainly keeps the column readable without claiming to know the schema.
 */
function describeFilters(filters: Record<string, unknown> | null, dash: string): string {
  if (!filters) {
    return dash;
  }

  const parts = Object.entries(filters)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`);

  return parts.length > 0 ? parts.join(' · ') : dash;
}
