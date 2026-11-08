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

export interface ReferenceConfigRow {
  path: string;
  value: string;
  label?: string;
  type?: string;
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
    const entry = payload as Record<string, unknown>;
    if (typeof entry['type'] === 'string' && Object.hasOwn(entry, 'value')) {
      const value = entry['value'];
      const label = entry['display_name'];
      out.push({
        path: prefix,
        type: entry['type'],
        label: typeof label === 'string' && label.trim() ? label : prefix,
        value:
          value == null
            ? ''
            : typeof value === 'object'
              ? JSON.stringify(value, null, 2)
              : String(value),
      });
      return out;
    }

    for (const [key, value] of Object.entries(entry)) {
      flattenConfigs(value, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }

  out.push({ path: prefix, value: String(payload as string | number | boolean) });
  return out;
}
