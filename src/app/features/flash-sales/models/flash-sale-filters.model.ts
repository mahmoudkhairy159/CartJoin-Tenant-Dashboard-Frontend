import { FlashSaleStatus, FlashSaleStatusValues } from '@domain/enums/flash-sale-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `FlashSaleController::indexFilters` whitelists `search, status, dateRange`
 * before merging the acting tenant in server-side. `dateRange` is a pair with
 * no shared control, as everywhere else.
 */
export interface FlashSaleFilters {
  status: FlashSaleStatus;
}

export const FLASH_SALE_FILTER_SPEC: FilterSpec<FlashSaleFilters> = {
  status: intEnumQueryValue(FlashSaleStatusValues),
};

export type FlashSalePageQuery = ListQuery<FlashSaleFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `flash_sales`.
 * `name` lives on `flash_sale_translations` and is not sortable.
 */
export const FLASH_SALE_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'status',
  'starts_at',
  'ends_at',
] as const;

/**
 * `FlashSaleProductController::index` whitelists `search, variantId, isActive`.
 * The list is already scoped to one sale by the route, so there is no sale
 * filter — the path segment is the scope.
 */
export interface FlashSaleProductFilters {
  variantId: number;
  isActive: 0 | 1;
}

export const FLASH_SALE_PRODUCT_FILTER_SPEC: FilterSpec<FlashSaleProductFilters> = {
  variantId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type FlashSaleProductPageQuery = ListQuery<FlashSaleProductFilters>;
