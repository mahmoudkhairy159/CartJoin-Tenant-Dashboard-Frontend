import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import { CATEGORY_SORTABLE_COLUMNS, CategoryListQuery } from '../models/category-filters.model';

export function categorySortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(CATEGORY_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * `dateRange` must reach Laravel as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`): `CategoryFilter::dateRange()` returns the
 * builder untouched for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently filter nothing.
 */
export function categoryListParams(query: CategoryListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    parentId: query.parentId,
    isActive: query.isActive,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...categorySortParams(query.sort),
  };
}
