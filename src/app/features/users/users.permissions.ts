import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/User/config/tenant_acl.php` — the same six keys the platform-admin
 * surface has.
 *
 * `toggle-is-active` is gated on `users.update`, so there is no toggle key.
 * There is also **no `restore-account` route on this guard**, so a customer's
 * self-deletion cannot be reversed from the store's dashboard; the platform
 * admin surface has one.
 */
export const USERS_PERMISSIONS = {
  show: 'users.show',
  create: 'users.create',
  update: 'users.update',
  destroy: 'users.destroy',
  export: 'users.export',
  import: 'users.import',
} as const satisfies Record<string, PermissionKey>;
