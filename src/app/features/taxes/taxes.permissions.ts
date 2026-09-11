import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Tax/config/tenant_acl.php` — four keys, applied in
 * `Tenant\TaxController::__construct`.
 *
 * Two things the platform-admin surface has and this one does not:
 *
 * - **No `taxes.toggle`.** `toggle-is-active` is gated on `taxes.update`, the
 *   same key as an ordinary edit.
 * - **No `taxes.export`.** The tenant routes expose no export at all, so the
 *   export button has nothing to call and is not rendered.
 */
export const TAX_PERMISSIONS = {
  show: 'taxes.show',
  create: 'taxes.create',
  update: 'taxes.update',
  destroy: 'taxes.destroy',
} as const satisfies Record<string, PermissionKey>;
