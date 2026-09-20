import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The keys `BrandController::indexFilters()` whitelists that a list screen can
 * carry — `search` comes from the base query. All are implemented in
 * `BrandFilter`.
 */
export interface BrandFilters {
  isActive: 0 | 1;
  websiteUrl: string;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const BRAND_FILTER_SPEC: FilterSpec<BrandFilters> = {
  isActive: zeroOrOneQueryValue,
  websiteUrl: stringQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type BrandListQuery = ListQuery<BrandFilters>;

export interface BrandDropdownQuery {
  search?: string;
  per_page?: number;
  isActive?: 0 | 1;
}

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `brands` (`sort_order`, `is_active`).
 * `name` and `slug` live on `brand_translations` and are not sortable.
 */
export const BRAND_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sort_order',
  'is_active',
] as const;
