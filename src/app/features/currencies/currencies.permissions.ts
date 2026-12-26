import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Currencies are **read-only** on this surface.
 *
 * `Modules/Currency/routes/tenant-api.php` exposes only `index`, `list-dropdown`
 * and `show`; there is no create, update or destroy for a tenant. Currencies are
 * platform reference data, picked by a store through `tenant_settings.currency_id`.
 *
 * The Currency module publishes its read permission to the tenant role editor.
 */
export const CURRENCY_PERMISSIONS = {
  show: 'currencies.show',
} as const satisfies Readonly<Record<'show', PermissionKey>>;
