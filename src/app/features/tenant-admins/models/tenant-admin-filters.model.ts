import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { TenantRoleSort } from '@features/tenant-roles/models/tenant-role-filters.model';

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

export type TenantAdminSort = TenantRoleSort;

export type TenantAdminListQuery = Omit<ListQuery<TenantAdminFilters>, 'sort'> & {
  sort?: TenantAdminSort;
};

export const TENANT_ADMIN_SORTABLE_COLUMNS: readonly string[] = ['id', 'created_at', 'updated_at'];
