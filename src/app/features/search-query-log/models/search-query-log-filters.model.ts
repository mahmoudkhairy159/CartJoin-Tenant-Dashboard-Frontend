import {
  FilterSpec,
  ListQuery,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The controller builds its filter array by hand, so **only three** keys reach
 * the repository: `search`, `zeroResultsOnly` and `dateRange`. Anything else in
 * the query string is dropped before the repository sees it.
 *
 * `zeroResultsOnly` is read with `$request->boolean(...)`, so it narrows only
 * when truthy — `0` is the same as omitting it, and the filter is offered as a
 * single "no results" option rather than a two-way toggle that would imply a
 * "had results" view the API cannot serve.
 *
 * **Nothing is sortable.** The controller paginates the filtered query and
 * never reads `sortBy` or `sortDirection`.
 *
 * `tenantId` is deliberately absent: the controller answers **404** when a
 * supplied one differs from the JWT's, so sending it can only break the page.
 */
export interface SearchQueryLogFilters {
  zeroResultsOnly: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const SEARCH_QUERY_LOG_FILTER_SPEC: FilterSpec<SearchQueryLogFilters> = {
  zeroResultsOnly: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SearchQueryLogListQuery = ListQuery<SearchQueryLogFilters>;
