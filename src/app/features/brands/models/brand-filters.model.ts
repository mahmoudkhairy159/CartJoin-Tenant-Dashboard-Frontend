import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The four scalar keys `BrandController::indexFilters()` whitelists that a
 * list screen can carry (`search` comes from the base query; `dateRange` is
 * deliberately not exposed — same call as categories/taxes, see the service
 * note). All are implemented in `BrandFilter`.
 */
export interface BrandFilters {
  isActive: 0 | 1;
  websiteUrl: string;
}

export const BRAND_FILTER_SPEC: FilterSpec<BrandFilters> = {
  isActive: zeroOrOneQueryValue,
  websiteUrl: stringQueryValue,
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
