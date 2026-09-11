import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Tenant/config/tenant_acl.php` — the `my-tenant-management` group,
 * applied in `Tenant\TenantController::__construct`:
 *
 * ```php
 * tenantPermission:my-tenant-management.show                 -> show, suspensionState
 * tenantPermission:my-tenant-management.update               -> update
 * tenantPermission:my-tenant-management.update-working-hours -> updateWorkingHours
 * tenantPermission:my-tenant-management.update-owners        -> updateOwners
 * ```
 *
 * The same group also gates branches (`Tenant\TenantBranchController`), which is
 * why `store` and `destroy` appear here with no screen of their own on the store
 * profile: they belong to the branches feature and are declared once.
 */
export const MY_STORE_PERMISSIONS = {
  show: 'my-tenant-management.show',
  update: 'my-tenant-management.update',
  updateWorkingHours: 'my-tenant-management.update-working-hours',
  updateOwners: 'my-tenant-management.update-owners',
  /** Branch create/delete — see `TenantBranchController`. */
  create: 'my-tenant-management.store',
  destroy: 'my-tenant-management.destroy',
} as const satisfies Record<string, PermissionKey>;
