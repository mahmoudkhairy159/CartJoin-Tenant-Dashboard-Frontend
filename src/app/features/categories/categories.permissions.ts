import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Category/config/tenant_acl.php` — four keys, applied in
 * `Tenant\CategoryController::__construct`.
 *
 * Two things the platform-admin surface has and this one does not:
 *
 * - **No `categories.toggle`.** `toggle-is-active` is gated on `categories.update`, the
 *   same key as an ordinary edit.
 * - **No `categories.export`.** The tenant routes expose no export at all, so the
 *   export button has nothing to call and is not rendered.
 */
export const CATEGORY_PERMISSIONS = {
  show: 'categories.show',
  create: 'categories.create',
  update: 'categories.update',
  destroy: 'categories.destroy',
} as const satisfies Record<string, PermissionKey>;
