import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `PriceListController::indexFilters()` whitelists
 * `search, userGroupId, currencyId, isActive, dateRange`.
 * `UserGroupController::indexFilters()` whitelists `search, isDefault, dateRange`.
 *
 * `dateRange` is a pair and has no shared control, so neither screen exposes
 * it — the call already made for categories, brands, taxes, inventory and
 * product prices.
 *
 * Both go through `BaseController::handleIndex`, so each sorts by the base
 * three plus the domain columns on its own table — see the two constants below.
 */

export interface PriceListFilters {
  userGroupId: number;
  currencyId: number;
  isActive: 0 | 1;
}

export const PRICE_LIST_FILTER_SPEC: FilterSpec<PriceListFilters> = {
  userGroupId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type PriceListPageQuery = ListQuery<PriceListFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `price_lists`.
 */
export const PRICE_LIST_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'name',
  'is_active',
] as const;

export interface UserGroupFilters {
  isDefault: 0 | 1;
}

export const USER_GROUP_FILTER_SPEC: FilterSpec<UserGroupFilters> = {
  isDefault: zeroOrOneQueryValue,
};

export type UserGroupPageQuery = ListQuery<UserGroupFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `user_groups`.
 * `is_default` is not in the allowlist.
 */
export const USER_GROUP_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at', 'name'] as const;

/** The page sizes every list in this module offers. */
export const PRICE_LIST_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
