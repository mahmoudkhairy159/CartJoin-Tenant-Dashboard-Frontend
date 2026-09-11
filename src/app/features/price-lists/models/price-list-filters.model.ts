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
 * Neither controller overrides `indexSortableColumns()`, and neither list is
 * sorted on anything a user would want to sort by, so no sort is offered.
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

export interface UserGroupFilters {
  isDefault: 0 | 1;
}

export const USER_GROUP_FILTER_SPEC: FilterSpec<UserGroupFilters> = {
  isDefault: zeroOrOneQueryValue,
};

export type UserGroupPageQuery = ListQuery<UserGroupFilters>;
