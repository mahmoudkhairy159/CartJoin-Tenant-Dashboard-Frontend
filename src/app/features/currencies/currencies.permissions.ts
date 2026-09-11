import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Currencies are **read-only** on this surface.
 *
 * `Modules/Currency/routes/tenant-api.php` exposes only `index`, `list-dropdown`
 * and `show`; there is no create, update or destroy for a tenant. Currencies are
 * platform reference data, picked by a store through `tenant_settings.currency_id`.
 *
 * ⚠️ `currencies.show` is enforced by
 * `Tenant\CurrencyController::__construct` (`tenantPermission:currencies.show`)
 * but `Modules/Currency/config/` ships no `tenant_acl.php`, so the key never
 * appears in `GET /permissions` and cannot be granted to a CUSTOM role. It is
 * carried in `UNCATALOGUED_PERMISSION_KEYS`. Until the backend catalogues it,
 * only an ALL role can read currencies — see the proposed patch in
 * `tenant-dashboard-frontend-documentation/backend-patches/`.
 */
export const CURRENCY_PERMISSIONS = {
  show: 'currencies.show',
} as const satisfies Readonly<Record<'show', PermissionKey>>;
