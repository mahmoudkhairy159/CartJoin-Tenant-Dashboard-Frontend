import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { TAX_SORTABLE_COLUMNS, TaxListQuery } from '../models/tax-filters.model';

export const TAX_DROPDOWN_PAGE_SIZE = 100;

/**
 * Drops a sort the platform cannot honour rather than forwarding it.
 *
 * `TaxController` sorts on real columns only; `name` lives on
 * `tax_translations` and would be silently ignored, leaving the UI showing a
 * sort the server never applied.
 */
export function taxSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(TAX_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * The exact filter set `TaxController::indexFilters()` whitelists — anything
 * else is dropped here rather than sent and silently ignored.
 */
export function taxListParams(query: TaxListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    countryId: query.countryId,
    ...taxSortParams(query.sort),
  };
}
