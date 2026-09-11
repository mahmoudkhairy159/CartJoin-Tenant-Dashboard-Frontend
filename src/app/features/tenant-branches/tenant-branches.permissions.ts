import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Branches have **no keys of their own** on this surface.
 *
 * `Tenant\TenantBranchController` gates every action on the store's own
 * `my-tenant-management` group — a branch is part of the store, not a separate
 * thing to grant:
 *
 * ```php
 * tenantPermission:my-tenant-management.show    -> index, show
 * tenantPermission:my-tenant-management.store   -> store
 * tenantPermission:my-tenant-management.update  -> update
 * tenantPermission:my-tenant-management.destroy -> destroy
 * ```
 *
 * The platform-admin surface has a dedicated `tenant-branches.*` group; those
 * keys are absent from the generated tenant union, so referencing one would not
 * compile. There is also no export and no import route here.
 */
export const TENANT_BRANCH_PERMISSIONS = {
  show: 'my-tenant-management.show',
  create: 'my-tenant-management.store',
  update: 'my-tenant-management.update',
  destroy: 'my-tenant-management.destroy',
} as const satisfies Record<string, PermissionKey>;
