import { ConfigValueType } from '@domain/enums/config-value-type';

/**
 * The acting store's settings — `Modules/Settings`, a **singleton**:
 * `GET /settings`, `PUT /settings`, `GET /settings/export`. No `{id}` segment,
 * because the tenant comes from the JWT.
 *
 * The response is **self-describing**: every entry carries its `value`, its
 * `type`, a `display_name` and a `writable` flag, built from the backend's
 * `settings_registry` at request time. So the screen renders whatever the
 * server sends rather than hard-coding a key list — a new registry key appears
 * without a frontend change, and a key that stops being writable goes
 * read-only on its own.
 *
 * ⚠️ **A missing row is a 404, never an implicit create.** A tenant whose
 * settings row does not exist gets "not found" — the same shape a cross-tenant
 * probe would see — so the screen renders a not-found state rather than an
 * empty form that would fail to save.
 *
 * ⚠️ **`PUT` answers a message, not the settings.** The service returns a
 * diff internally but the controller sends `messageResponse(...)`, so a save
 * refetches.
 *
 * ⚠️ **The export is JSON, not a file** — the same shape as the audit log's:
 * `{version, exported_at, source_tenant_id, settings}`, replayable against the
 * platform admin's import endpoint, which this guard does not have.
 */

export interface TenantSettingEntry {
  value: string | number | boolean | null;
  type: ConfigValueType | string;
  /** Server-supplied English label; there is no translation key for it. */
  display_name: string;
  /**
   * `false` for platform-admin-only terms (`vendor_product_auto_publish`) and
   * for the observer-derived columns (`timezone`, `tax_rate`), which are
   * unregistered and cannot be written at all.
   */
  writable: boolean;
}

export interface TenantSettings {
  tenant_id: number | null;
  settings: Record<string, TenantSettingEntry>;
}

/** `{version, exported_at, source_tenant_id, settings}` — a portable snapshot. */
export interface TenantSettingsExport {
  version: string | number | null;
  exported_at: string | null;
  source_tenant_id: number | null;
  settings: Record<string, unknown>;
}

/**
 * The update payload: only the keys that changed, and only writable ones.
 *
 * `UpdateTenantSettingRequest` rejects an **empty payload** (422 with
 * `empty-payload`) and rejects a registered-but-not-tenant-writable key by
 * name — a refusal, not a silent drop — so both are worth preventing
 * client-side.
 */
export type TenantSettingsPayload = Record<string, string | number | boolean | null>;

/** One entry with its key, for rendering. */
export interface TenantSettingRow extends TenantSettingEntry {
  key: string;
}

export function tenantSettingRows(settings: TenantSettings | null): readonly TenantSettingRow[] {
  if (!settings) {
    return [];
  }

  return Object.entries(settings.settings).map(([key, entry]) => ({ key, ...entry }));
}

/**
 * The three shipping-origin keys are validated **as a unit** by
 * `ValidatesShippingOrigin`: the state must belong to the country and the city
 * to the state, so a partial write that would leave an inconsistent chain is
 * rejected. A screen that lets one change must therefore send all three.
 */
export const SHIPPING_ORIGIN_KEYS = [
  'shipping_origin_country_id',
  'shipping_origin_state_id',
  'shipping_origin_city_id',
] as const;

export function isShippingOriginKey(key: string): boolean {
  return (SHIPPING_ORIGIN_KEYS as readonly string[]).includes(key);
}

/** `currency_id` is an `exists:currencies,id` reference, not a free number. */
export const CURRENCY_SETTING_KEY = 'currency_id';

/**
 * Normalises an entry's value for a form control.
 *
 * Booleans arrive already cast by `ConfigValueType::cast`, but a `null` boolean
 * is a real state — "never set" — and must not silently become `false` on a
 * screen that would then save it.
 */
export function settingControlValue(entry: TenantSettingEntry): string | number | boolean | null {
  return entry.value;
}

/**
 * Builds the smallest honest payload: the writable keys whose value the
 * operator actually changed.
 *
 * Sending an unchanged key is harmless but noisy; sending a non-writable one
 * is a 422 naming that key; sending nothing at all is also a 422. The caller
 * checks for the empty case before requesting.
 */
export function tenantSettingsDiff(
  original: TenantSettings | null,
  next: TenantSettingsPayload,
): TenantSettingsPayload {
  if (!original) {
    return {};
  }

  const diff: TenantSettingsPayload = {};

  for (const [key, value] of Object.entries(next)) {
    const entry = original.settings[key];
    if (!entry || !entry.writable) {
      continue;
    }

    if (!sameValue(entry.value, value)) {
      diff[key] = value;
    }
  }

  return diff;
}

/**
 * Value equality across the wire's looseness: a number may come back as a
 * numeric string, and `null` and `''` both mean "not set" for a nullable id.
 */
function sameValue(
  current: string | number | boolean | null,
  next: string | number | boolean | null,
): boolean {
  const normalise = (value: string | number | boolean | null) =>
    value === null || value === '' ? null : typeof value === 'boolean' ? value : String(value);

  return normalise(current) === normalise(next);
}
