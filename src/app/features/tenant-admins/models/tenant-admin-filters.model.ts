import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `TenantAdminFilter` implements `search`, `tenantId`, `roleId`, `blocked`,
 * `isActive` and `deletedByUser`.
 *
 * `tenantId` is absent here on purpose: `TenantAdminController::indexFilters()`
 * merges `['tenantId' => $this->resolvedTenantId()]` **over** the request, so a
 * value sent from this surface is overwritten with the acting tenant. Modelling
 * it would offer a control that cannot change anything.
 */
export interface TenantAdminFilters {
  roleId: number;
  isActive: 0 | 1;
  blocked: 0 | 1;
  /** Accounts the holder closed themselves, via `DELETE /auth/account`. */
  deletedByUser: 0 | 1;
}

export const TENANT_ADMIN_FILTER_SPEC: FilterSpec<TenantAdminFilters> = {
  roleId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  blocked: zeroOrOneQueryValue,
  deletedByUser: zeroOrOneQueryValue,
};

export type TenantAdminSortField = 'id' | 'created_at' | 'updated_at' | 'email' | 'is_active';

export interface TenantAdminSort extends Omit<ListQuerySort, 'field'> {
  field: TenantAdminSortField;
}

export type TenantAdminListQuery = Omit<ListQuery<TenantAdminFilters>, 'sort'> & {
  sort?: TenantAdminSort;
};

/**
 * `BaseController::indexSortableColumns()` — the base three plus `email` and
 * `is_active`, which physically exist on `tenant_admins`. `blocked` is not in
 * the allowlist.
 */
export const TENANT_ADMIN_SORTABLE_COLUMNS: readonly string[] = [
  'id',
  'created_at',
  'updated_at',
  'email',
  'is_active',
];

/** The page sizes every list in this module offers. */
export const TENANT_ADMIN_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
