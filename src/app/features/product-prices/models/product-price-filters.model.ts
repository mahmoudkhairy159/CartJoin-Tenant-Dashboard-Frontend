import { ProductPriceType, ProductPriceTypeValues } from '@domain/enums/product-price-type';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `ProductPriceController::indexFilters()` whitelists
 * `search, variantId, type, minQty, active, priceRange, dateRange` and stamps
 * `tenantId` and `vendorId: null` from the auth context.
 *
 * `priceRange` and `dateRange` are both pairs, and the shared filter bar has no
 * range control, so neither is exposed — the same call made for categories,
 * brands, taxes and inventory.
 *
 * `active` is exposed even though nothing in the dashboard can change the flag:
 * a price created through this form is active, and filtering for the inactive
 * ones is the only way to notice any that are not.
 */
export interface ProductPriceFilters {
  variantId: number;
  type: ProductPriceType;
  minQty: number;
  active: 0 | 1;
}

export const PRODUCT_PRICE_FILTER_SPEC: FilterSpec<ProductPriceFilters> = {
  variantId: positiveIntegerQueryValue,
  type: intEnumQueryValue(ProductPriceTypeValues),
  minQty: positiveIntegerQueryValue,
  active: zeroOrOneQueryValue,
};

export type ProductPriceListQuery = ListQuery<ProductPriceFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus `type` and
 * `price`, which physically exist on `product_prices`. `min_quantity` is not in
 * the allowlist and `is_active` is derived from the window, not a column.
 */
export const PRODUCT_PRICE_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'type',
  'price',
] as const;

/** The page sizes every list in this module offers. */
export const PRODUCT_PRICE_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
