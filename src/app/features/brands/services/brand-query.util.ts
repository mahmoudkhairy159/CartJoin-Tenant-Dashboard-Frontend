import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import { BRAND_SORTABLE_COLUMNS, BrandListQuery } from '../models/brand-filters.model';

export function brandSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(BRAND_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * `dateRange` must reach Laravel as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`): `BrandFilter::dateRange()` returns the
 * builder untouched for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently filter nothing.
 */
export function brandListParams(query: BrandListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    websiteUrl: query.websiteUrl,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...brandSortParams(query.sort),
  };
}
