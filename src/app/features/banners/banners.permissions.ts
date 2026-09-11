import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Banner/config/tenant_acl.php` — four keys, applied in
 * `Tenant\BannerController::__construct`.
 *
 * Two things the platform-admin surface has and this one does not:
 *
 * - **No `banners.toggle`.** `toggle-is-active` is gated on `banners.update`, the
 *   same key as an ordinary edit.
 * - **No `banners.export`.** The tenant routes expose no export at all, so the
 *   export button has nothing to call and is not rendered.
 */
export const BANNER_PERMISSIONS = {
  show: 'banners.show',
  create: 'banners.create',
  update: 'banners.update',
  destroy: 'banners.destroy',
} as const satisfies Record<string, PermissionKey>;
