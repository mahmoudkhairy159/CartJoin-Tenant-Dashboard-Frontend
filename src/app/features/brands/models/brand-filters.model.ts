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
 * Mirrors the default `indexSortableColumns()` allowlist — `BrandController`
 * does not override it, so only `id`, `created_at`, `updated_at` are sortable;
 * `sort_order` and `name` degrade silently to `created_at` server-side.
 */
export const BRAND_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
