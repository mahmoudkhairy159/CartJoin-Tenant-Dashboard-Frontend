import { PermissionKey } from '@core/authorization/permission-keys';

/** Platform-admin grants used to manage tenant roles. */
export const TENANT_ROLE_PERMISSIONS = {
  show: 'tenant-roles.show',
  create: 'tenant-roles.create',
  update: 'tenant-roles.update',
  destroy: 'tenant-roles.destroy',
} as const satisfies Record<string, PermissionKey>;
