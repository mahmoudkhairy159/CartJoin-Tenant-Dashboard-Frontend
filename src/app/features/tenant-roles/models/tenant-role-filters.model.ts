import { ListQuery, ListQuerySort } from '@shared/utils/list-query';

/**
 * Roles have **no filters** on this surface.
 *
 * `TenantRoleFilter` implements only `search` and `tenantId`, and `tenantId` is
 * force-scoped to the acting tenant by the controller — a value sent from here
 * would be overwritten, and sending one is forbidden anyway. `search` is a base
 * list param, not a filter. So the filter bar offers search and nothing else,
 * and this type stays empty rather than claiming controls the API cannot honour.
 */
export type TenantRoleFilters = Record<never, never>;

export type TenantRoleSortField = 'id' | 'created_at' | 'updated_at';

export interface TenantRoleSort extends Omit<ListQuerySort, 'field'> {
  field: TenantRoleSortField;
}

export type TenantRoleListQuery = Omit<ListQuery<TenantRoleFilters>, 'sort'> & {
  sort?: TenantRoleSort;
};

export const TENANT_ROLE_SORTABLE_COLUMNS: readonly TenantRoleSortField[] = [
  'id',
  'created_at',
  'updated_at',
];

/** The page sizes every list in this module offers. */
export const TENANT_ROLE_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
