import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  twoElementRangeQueryValue,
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
 * `createdBetween` is `whereBetween('created_at', $dates)` and is ignored
 * unless it arrives as exactly two elements, so it rides the wire as the
 * indexed pair `createdBetween[0]`/`createdBetween[1]` — never a bare scalar.
 *
 * `createdBy` and `updatedBy` take an **admin id** (`created_by_id` /
 * `updated_by_id`). They are reachable but still unexposed: offering them
 * means a tenant-admin picker rather than a text field, which is a larger
 * change than a filter definition.
 */
export interface UserFilters {
  isActive: 0 | 1;
  blocked: 0 | 1;
  verified: 0 | 1;
  createdBetween: readonly [string, string];
}

export const USER_FILTER_SPEC: FilterSpec<UserFilters> = {
  isActive: zeroOrOneQueryValue,
  blocked: zeroOrOneQueryValue,
  verified: zeroOrOneQueryValue,
  createdBetween: twoElementRangeQueryValue,
};

/** Whitelisted by `BaseController::indexSortableColumns()` for `users`. */
export type UserSortField = 'id' | 'created_at' | 'updated_at' | 'email' | 'phone' | 'is_active';

export interface UserSort extends ListQuerySort {
  field: UserSortField;
}

export type UserListQuery = Omit<ListQuery<UserFilters>, 'sort'> & {
  sort?: UserSort;
};
