import { QueryParamValue } from '@core/api/query-params.util';
import { FlashSalePageQuery, FlashSaleProductPageQuery } from '../models/flash-sale-filters.model';

/** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
export const FLASH_SALE_PAGE_SIZE = 10;

export function flashSaleListParams(query: FlashSalePageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? FLASH_SALE_PAGE_SIZE,
    search: query.search,
    status: query.status,
    ...(query.sort ? { sortBy: query.sort.field, sortDirection: query.sort.direction } : {}),
  };
}

export function flashSaleProductListParams(
  query: FlashSaleProductPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? FLASH_SALE_PAGE_SIZE,
    search: query.search,
    variantId: query.variantId,
    isActive: query.isActive,
  };
}
