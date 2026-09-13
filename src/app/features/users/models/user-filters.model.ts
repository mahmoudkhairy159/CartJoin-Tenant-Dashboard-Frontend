import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The tenant `UserController::indexFilters()` hand-writes its whitelist —
 * `search, isActive, blocked, verified, createdBetween, createdBy, updatedBy` —
 * then stamps `tenantId` from the auth context.
 *
 * Two differences from the platform-admin surface, both in that one method:
 *
 * - **`isActive` is whitelisted here and not there.** The admin screen has no
 *   active-state filter because its controller never forwards the key; this one
 *   does, so the filter exists.
 * - **`userGroupId` is whitelisted there and not here**, even though
 *   `UserFilter::userGroupId()` exists and customer groups are a tenant
 *   feature. Filtering customers by group is therefore not possible from this
 *   dashboard; the group's own page lists its members instead.
 *
 * `createdBetween`, `createdBy` and `updatedBy` are reachable but have no
 * shared control, so they are not exposed — the call made throughout.
 */
export interface UserFilters {
  isActive: 0 | 1;
  blocked: 0 | 1;
  verified: 0 | 1;
}

export const USER_FILTER_SPEC: FilterSpec<UserFilters> = {
  isActive: zeroOrOneQueryValue,
  blocked: zeroOrOneQueryValue,
  verified: zeroOrOneQueryValue,
};

/** Whitelisted by `BaseController::indexSortableColumns()` for `users`. */
export type UserSortField = 'id' | 'created_at' | 'updated_at' | 'email' | 'phone' | 'is_active';

export interface UserSort extends ListQuerySort {
  field: UserSortField;
}

export type UserListQuery = Omit<ListQuery<UserFilters>, 'sort'> & {
  sort?: UserSort;
};
