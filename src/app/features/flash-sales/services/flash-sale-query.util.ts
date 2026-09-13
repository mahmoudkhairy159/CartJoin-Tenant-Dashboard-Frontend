import { QueryParamValue } from '@core/api/query-params.util';
import { sortQueryParams } from '@shared/utils/list-query';
import {
  FLASH_SALE_SORTABLE_COLUMNS,
  FlashSalePageQuery,
  FlashSaleProductPageQuery,
} from '../models/flash-sale-filters.model';

/** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
export const FLASH_SALE_PAGE_SIZE = 10;

export function flashSaleListParams(query: FlashSalePageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? FLASH_SALE_PAGE_SIZE,
    search: query.search,
    status: query.status,
    ...sortQueryParams(query.sort, FLASH_SALE_SORTABLE_COLUMNS),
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
