import { PermissionKey } from '@core/authorization/permission-keys';

export const TENANT_BRANCH_PERMISSIONS = {
  show: 'tenant-branches.show',
  create: 'tenant-branches.create',
  update: 'tenant-branches.update',
  destroy: 'tenant-branches.destroy',
  lifecycle: 'tenant-branches.lifecycle',
} as const satisfies Record<string, PermissionKey>;
