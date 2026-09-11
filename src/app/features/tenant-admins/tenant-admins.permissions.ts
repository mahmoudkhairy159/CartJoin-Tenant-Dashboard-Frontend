import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Platform-admin grants used to manage tenant administrators.
 *
 * Export/import are deliberately absent: the backend exposes dispatch routes
 * but no status, preview, or download routes, so D-004 defers bulk tooling.
 */
export const TENANT_ADMIN_PERMISSIONS = {
  show: 'tenant-admins.show',
  create: 'tenant-admins.create',
  update: 'tenant-admins.update',
  destroy: 'tenant-admins.destroy',
} as const satisfies Record<string, PermissionKey>;
