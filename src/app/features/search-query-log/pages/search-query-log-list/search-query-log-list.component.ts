import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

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
import { SearchQueryLogApiService } from '../../services/search-query-log-api.service';

/**
 * What shoppers searched for on the storefront.
 *
 * The one filter worth having is **"found nothing"**: a query with zero results
 * is a gap in the catalogue — a product that is missing, mis-named or
 * unpublished — so those rows are marked and can be isolated.
 *
 * `zeroResultsOnly` is read server-side with `$request->boolean(...)`, so it
 * narrows only when truthy. There is no "had results" counterpart, which is why
 * the filter offers one option rather than two.
 *
 * Read-only, and no export: the module exposes one route on this guard.
 */
@Component({
  selector: 'app-search-query-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
      kind: 'text',
      key: 'dateRange',
      label: this.i18n.instant('searchQueryLog.filters.dateRange'),
      placeholder: this.i18n.instant('searchQueryLog.filters.dateRangePlaceholder'),
      dir: 'ltr',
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
