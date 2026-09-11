import { QueryParamValue } from '@core/api/query-params.util';
import { BaseListQuery, ListQuerySort } from '@shared/utils/list-query';
import { GEO_SORTABLE_COLUMNS } from '../models/geo-filters.model';

/**
 * The default page size every geo dropdown call sends.
 *
 * `listDropdown()` resolves its size through
 * `AdminDropdown::perPageFromRequestDefault(10)`, and the controllers do **not**
 * use the repositories' `listForDropdown()` helper — so an omitted `per_page`
 * returns ten rows ordered `created_at desc`. A country picker that trusted the
 * default would silently offer ten arbitrary countries. Always send a size.
 */
export const GEO_DROPDOWN_PAGE_SIZE = 100;

/**
 * Narrows a client-requested sort to what the platform actually honours.
 *
 * Anything outside the base whitelist falls back to `created_at desc`
 * server-side, so emitting it would produce a URL that claims a sort the list
 * does not have. Dropping it keeps the URL honest.
 */
export function geoSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(GEO_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/** The paging + search params shared by all three geo lists. */
export function geoBaseParams(query: BaseListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    ...geoSortParams(query.sort),
  };
}
