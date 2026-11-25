import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';

/**
 * The scalar keys `ProductController::indexFilters()` whitelists: `search`
 * (base) plus `status`, `type`, `vendorId`, `brandId`, `categoryId` and
 * `isFeatured`, and `dateRange` — a two-element array. All are implemented in
 * `ProductFilter`.
 *
 * `tenantId` is not here — the controller merges the acting store over the
 * request. `vendorId` is, and is legitimate: a store's catalog can carry
 * vendor-supplied products worth filtering by.
 */
export interface ProductFilters {
  vendorId: number;
  brandId: number;
  categoryId: number;
  status: ProductStatus;
  type: ProductType;
  isFeatured: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const enumQueryValue =
  <T extends number>(values: readonly T[]) =>
  (raw: unknown): T | undefined => {
    const parsed = positiveIntegerQueryValue(raw);
    return (values as readonly unknown[]).includes(parsed) ? (parsed as T) : undefined;
  };

export const PRODUCT_FILTER_SPEC: FilterSpec<ProductFilters> = {
  vendorId: positiveIntegerQueryValue,
  brandId: positiveIntegerQueryValue,
  categoryId: positiveIntegerQueryValue,
  status: enumQueryValue<ProductStatus>([
    1,
    2,
    3,
    4,
    5, // ProductStatusValues, spelled via literals for the spec type
  ] as ProductStatus[]),
  type: enumQueryValue<ProductType>([1, 2] as ProductType[]),
  isFeatured: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ProductListQuery = ListQuery<ProductFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `products` (`sku`, `type`, `status`).
 * `name` lives on `product_translations` and is not sortable; `brand` is a
 * relation.
 */
export const PRODUCT_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sku',
  'type',
  'status',
] as const;

/** What `GET product/products/list-dropdown` reads. */
export interface ProductDropdownQuery {
  search?: string;
  per_page?: number;
  page?: number;
  status?: ProductStatus;
  type?: ProductType;
}
