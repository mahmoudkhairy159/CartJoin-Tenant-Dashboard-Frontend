import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/TenantAdmin/config/tenant_acl.php` — the store's staff-account grants.
 *
 * `export` gates all three export routes (dispatch, status, download).
 * `import` is deliberately absent: the two import routes exist but the guard
 * exposes no validation-status route, so nothing could collect a preview.
 */
export const TENANT_ADMIN_PERMISSIONS = {
  show: 'tenant-admins.show',
  create: 'tenant-admins.create',
  update: 'tenant-admins.update',
  destroy: 'tenant-admins.destroy',
  export: 'tenant-admins.export',
  assignBranches: 'tenant-admins.assign-branches',
} as const satisfies Record<string, PermissionKey>;
