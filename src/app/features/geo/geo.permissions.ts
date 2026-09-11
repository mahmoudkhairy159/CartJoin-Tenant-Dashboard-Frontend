import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Geography is **read-only reference data** on this surface.
 *
 * `Modules/Area/routes/tenant-api.php` exposes index/show for countries, states
 * and cities plus the two cascade lookups, and nothing else — editing the world
 * map belongs to the platform admin.
 *
 * ⚠️ These three keys exist in `Modules/Area/config/tenant_acl.php`, so they are
 * assignable to a role, but the tenant controllers do **not** enforce them:
 * `GeoReadController::__construct` applies `auth:tenant-api` only. Any signed-in
 * tenant admin can read geo.
 *
 * The practical consequence: **do not gate a geo lookup on these keys.** Country,
 * state and city dropdowns appear inside branch, customer and shipping forms, and
 * hiding them from a role that merely lacks an unenforced key would break forms
 * the operator is otherwise allowed to submit. The keys are declared here so a
 * future gated screen has a typed constant rather than a string literal.
 */
export const COUNTRY_PERMISSIONS = {
  show: 'countries.show',
} as const satisfies Record<string, PermissionKey>;

export const STATE_PERMISSIONS = {
  show: 'states.show',
} as const satisfies Record<string, PermissionKey>;

export const CITY_PERMISSIONS = {
  show: 'cities.show',
} as const satisfies Record<string, PermissionKey>;

/** The three `show` keys, for hiding a whole nav group when none is held. */
export const GEO_SHOW_PERMISSIONS = [
  COUNTRY_PERMISSIONS.show,
  STATE_PERMISSIONS.show,
  CITY_PERMISSIONS.show,
] as const satisfies readonly PermissionKey[];
