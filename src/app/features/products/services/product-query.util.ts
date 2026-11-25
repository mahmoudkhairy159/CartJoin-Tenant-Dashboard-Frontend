import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import {
  PRODUCT_SORTABLE_COLUMNS,
  ProductDropdownQuery,
  ProductListQuery,
} from '../models/product-filters.model';

export function productSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(PRODUCT_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * The list query.
 *
 * `tenantId` is absent: `ProductController::indexFilters()` merges the acting
 * store over the request, so a value sent from here would be overwritten.
 * `vendorId` **is** legitimate — a store's catalog can hold vendor-supplied
 * products, and filtering by vendor is a real thing to want.
 *
 * `dateRange` must reach Laravel as a real two-element query array
 * (`dateRange[0]`/`dateRange[1]`): `ProductFilter::dateRange()` returns the
 * builder untouched for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently filter nothing.
 */
export function productListParams(query: ProductListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    vendorId: query.vendorId,
    brandId: query.brandId,
    categoryId: query.categoryId,
    status: query.status,
    type: query.type,
    isFeatured: query.isFeatured,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...productSortParams(query.sort),
  };
}

/**
 * The export query — narrower than the list's, and deliberately unpaged.
 *
 * `exportFilters()` whitelists only `search`, `status`, `type`, `vendorId` and
 * `brandId`, so `categoryId` and `isFeatured` are dropped rather than sent to be
 * ignored. Paging is dropped too: an export of "page 2" is never the intent.
 */
export function productExportParams(query: ProductListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    status: query.status,
    type: query.type,
    vendorId: query.vendorId,
    brandId: query.brandId,
  };
}

/** `listDropdown()` reads `search`, `status` and `type`, and nothing else. */
export function productDropdownParams(
  query: ProductDropdownQuery,
): Record<string, QueryParamValue> {
  return {
    search: query.search,
    per_page: query.per_page,
    page: query.page,
    status: query.status,
    type: query.type,
  };
}
