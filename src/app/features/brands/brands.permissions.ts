import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Brand/config/tenant_acl.php` — four keys, applied in
 * `Tenant\BrandController::__construct`.
 *
 * Two things the platform-admin surface has and this one does not:
 *
 * - **No `brands.toggle`.** `toggle-is-active` is gated on `brands.update`, the
 *   same key as an ordinary edit.
 * - **No `brands.export`.** The tenant routes expose no export at all, so the
 *   export button has nothing to call and is not rendered.
 */
export const BRAND_PERMISSIONS = {
  show: 'brands.show',
  create: 'brands.create',
  update: 'brands.update',
  destroy: 'brands.destroy',
} as const satisfies Record<string, PermissionKey>;
