import { EntityType } from './entity-destinations';

/**
 * The **one** place the frontend maps a polymorphic actor kind to the
 * fully-qualified PHP class name the backend stores and filters on.
 *
 * Two independent needs converge here:
 *
 * - **Filtering.** `SupportTicketFilter::creatorType()` / `assignedType()`
 *   compare against the **raw stored morph string** — `Modules\User\App\Models\User`
 *   — not the `class_basename` the Resource returns
 *   (support-tickets.md Constraint 3). A "filter by creator type" select must
 *   therefore *send* an FQCN while *displaying* a short name. Keeping the
 *   mapping in one constant is what stops that asymmetry leaking into
 *   templates.
 * - **Writing.** `assigned_id`/`assigned_type` carry **no** server-side
 *   validation — no `exists:`, no `Rule::in`, no morph-map constraint
 *   (Constraint 7) — so an arbitrary string is persisted verbatim and can turn
 *   a later `show` (which eager-loads `assigned`) into a 500. The client is
 *   the only guard, and a closed allow-list is that guard.
 *
 * There is **no `enforceMorphMap`** anywhere in the backend, so these are the
 * literal namespaces (verified against each model's `namespace` declaration).
 * Never build one of these strings by concatenation, and never accept one from
 * a free-text control.
 */
export const MORPH_ACTOR_CLASSES = {
  admin: 'Modules\\Admin\\App\\Models\\Admin',
  'tenant-admin': 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
  'vendor-admin': 'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
  user: 'Modules\\User\\App\\Models\\User',
} as const;

/** The stable frontend key for an actor kind; matches its `EntityType`. */
export type MorphActorKind = keyof typeof MORPH_ACTOR_CLASSES;

/** One of the four allow-listed fully-qualified class names. */
export type MorphActorClass = (typeof MORPH_ACTOR_CLASSES)[MorphActorKind];

export const MORPH_ACTOR_KINDS = Object.keys(MORPH_ACTOR_CLASSES) as readonly MorphActorKind[];

const MORPH_ACTOR_CLASS_VALUES: readonly string[] = Object.values(MORPH_ACTOR_CLASSES);

/**
 * The **assignable** subset. The migration's own comment names the three
 * candidate assignees (`TenantAdmin / Admin / VendorAdmin`,
 * `2025_11_27_124529_create_support_tickets_table.php:27-28`); a customer is a
 * ticket's creator, never its assignee.
 */
export const ASSIGNABLE_MORPH_ACTOR_KINDS: readonly MorphActorKind[] = [
  'admin',
  'tenant-admin',
  'vendor-admin',
];

/** True only for a member of the allow-list — never a "looks like a class" test. */
export function isMorphActorClass(value: unknown): value is MorphActorClass {
  return typeof value === 'string' && MORPH_ACTOR_CLASS_VALUES.includes(value);
}

/**
 * Normalizes whatever the wire carried — an FQCN, a `class_basename`
 * (`TenantAdmin`), or a snake/kebab alias — to a known kind, or `null` for
 * anything unrecognised.
 *
 * Returning `null` rather than the raw input is deliberate: an unknown morph
 * string must never reach the screen (it leaks the backend namespace layout)
 * and must never be sent back as a write.
 */
export function morphActorKind(type: string | null | undefined): MorphActorKind | null {
  if (!type) {
    return null;
  }

  const basename = type.split('\\').pop()?.trim();
  if (!basename) {
    return null;
  }

  const key = basename
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();

  return (MORPH_ACTOR_KINDS as readonly string[]).includes(key) ? (key as MorphActorKind) : null;
}

/** The FQCN for a kind, for a filter param or a write payload. */
export function morphActorClass(kind: MorphActorKind): MorphActorClass {
  return MORPH_ACTOR_CLASSES[kind];
}

/**
 * The FQCN a URL/query value settled on, or `undefined` when it is not on the
 * allow-list. Accepts either an FQCN or a short kind so a shareable filtered
 * URL can stay readable.
 */
export function morphActorClassQueryValue(raw: unknown): MorphActorClass | undefined {
  if (isMorphActorClass(raw)) {
    return raw;
  }
  const kind = typeof raw === 'string' ? morphActorKind(raw) : null;
  return kind ? MORPH_ACTOR_CLASSES[kind] : undefined;
}

/**
 * The detail destination for an actor kind, or `null` when this surface has none.
 *
 * On the platform-admin surface every kind is also an `EntityType`, so the two
 * are interchangeable there. Here they are not: a support ticket may well be
 * assigned to a platform `admin` or a `vendor-admin`, and a customer (`user`)
 * raises tickets, but the tenant guard exposes no detail route for any of them.
 * Only `tenant-admin` resolves.
 *
 * Callers must keep rendering the actor's name for a `null` result — an actor
 * the operator cannot navigate to is still an actor they need to see.
 */
export function morphActorEntityType(kind: MorphActorKind | null): EntityType | null {
  return kind === 'tenant-admin' ? 'tenant-admin' : null;
}
