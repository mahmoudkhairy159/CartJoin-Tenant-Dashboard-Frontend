/**
 * Platform reference data, read-only on this surface — `Modules/Core`'s tenant
 * routes plus the currency and geography lists.
 *
 * None of it belongs to the store: colours, tags, the platform configs and the
 * import templates are the platform's, and a tenant admin reads them to fill
 * in its own records. There is no create, update or delete for any of it on
 * this guard.
 */

/** `Tenant\Color\ColorResource` — a hex code and a translated title. */
export interface ReferenceColor {
  id: number;
  code: string | null;
  /** Resolved for the request's `Accept-Language`. */
  title: string | null;
  translations?: unknown;
}

/**
 * `Tenant\Tag\TagResource`.
 *
 * `TagController::index` merges `['isActive' => 1]` into the filters, so this
 * list is **always** active-only — an inactive tag is unreachable here, and a
 * status filter would be a control that cannot change anything.
 */
export interface ReferenceTag {
  id: number;
  name: string | null;
  is_active: number | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * One platform config entry, as `CoreConfigRepository::getConfigsBySections`
 * returns them: grouped by section, each a key/value pair with a type.
 *
 * The tenant route exposes the `general`, `contacts` and `mobile` sections
 * only — `getAllTenantConfigs` pins that list — so a key from another section
 * is not missing, it is deliberately out of scope.
 */
export interface ReferenceConfig {
  key: string;
  value: unknown;
  section?: string | null;
  type?: string | null;
}

/**
 * The config payload is a map, not a list, and its nesting is the repository's
 * own — so it is flattened for display rather than assumed to be one level.
 */
export interface ReferenceConfigRow {
  path: string;
  value: string;
}

export function flattenConfigs(
  payload: unknown,
  prefix = '',
  out: ReferenceConfigRow[] = [],
): readonly ReferenceConfigRow[] {
  if (payload === null || payload === undefined) {
    return out;
  }

  if (Array.isArray(payload)) {
    payload.forEach((entry, index) => flattenConfigs(entry, `${prefix}[${index}]`, out));
    return out;
  }

  if (typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      flattenConfigs(value, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }

  out.push({ path: prefix, value: String(payload as string | number | boolean) });
  return out;
}
