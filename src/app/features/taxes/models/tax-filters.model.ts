import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The filters `TaxController::indexFilters()` whitelists, minus `search` (which
 * every list carries) and `dateRange` (no list screen exposes a created-at
 * range yet). `TaxFilter` also implements `code` and `name`, but the controller
 * does not pass them through, so they are not filters on this surface.
 */
export interface TaxFilters {
  countryId: number;
  isActive: 0 | 1;
}

export const TAX_FILTER_SPEC: FilterSpec<TaxFilters> = {
  countryId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type TaxListQuery = ListQuery<TaxFilters>;

export interface TaxDropdownQuery {
  search?: string;
  page?: number;
  per_page?: number;
  isActive?: 0 | 1;
  countryId?: number;
}

/**
 * Real columns only — `code`, `rate` and `is_active` physically exist on
 * `taxes`; `name` lives on `tax_translations` and is not sortable.
 */
export const TAX_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'code',
  'rate',
  'is_active',
] as const;

/** The page sizes every list in this module offers. */
export const TAX_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
