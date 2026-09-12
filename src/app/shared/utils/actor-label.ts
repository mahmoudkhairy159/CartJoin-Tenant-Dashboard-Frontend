import { EntityType, auditEntityType } from './entity-destinations';

/**
 * Several modules serialize a polymorphic actor (`changed_by`, `created_by`,
 * …) as `{type, id}` with **no name**, and `type` is not always the safe
 * snake_case morph alias — modules that don't call `enforceMorphMap` put the
 * raw PHP fully-qualified class name (`Modules\Admin\App\Models\Admin`) on
 * the wire instead. That string must never reach the screen — it leaks the
 * backend's namespace layout — so every caller reduces it to a basename
 * first via these shared helpers instead of rendering `type` directly.
 */
function actorBasename(type: string | null | undefined): string | null {
  if (!type) {
    return null;
  }
  // Handles both `Modules\Admin\App\Models\Admin` and a bare `Admin`/`admin`.
  const last = type.split('\\').pop()?.trim();
  return last ? last : null;
}

/** Normalizes `TenantAdmin`, `tenant_admin` and `tenant-admin` to one key. */
function actorKey(type: string | null | undefined): string | null {
  const basename = actorBasename(type);
  return basename
    ? basename
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/-/g, '_')
        .toLowerCase()
    : null;
}

const KNOWN_ACTOR_KEYS = ['admin', 'tenant_admin', 'vendor_admin', 'user'] as const;

/**
 * The four actor kinds with an implemented, independently guarded detail
 * route — once normalized to a basename key, a polymorphic actor and an
 * audit actor are the same mapping problem, so this composes the shared
 * `entity-destinations` resolver instead of re-listing the cases.
 */
export function resolveActorEntityType(type: string | null | undefined): EntityType | null {
  return auditEntityType(actorKey(type));
}

/**
 * i18n key for a known actor kind under the given namespace (e.g.
 * `orders.actors`, `refunds.actors`), or `null` for an unrecognised one — the
 * caller then falls back to a neutral "unknown actor" string rather than
 * echoing the class name.
 */
export function actorLabelKey(type: string | null | undefined, namespace: string): string | null {
  const key = actorKey(type);
  return key && (KNOWN_ACTOR_KEYS as readonly string[]).includes(key)
    ? `${namespace}.${key}`
    : null;
}
