// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Reports/App/Enums/CohortActorType.php  (backed by int)

export const CohortActorType = {
  ADMIN: 1,
  TENANT: 2,
  VENDOR: 3,
} as const;

export type CohortActorType = (typeof CohortActorType)[keyof typeof CohortActorType];

export const CohortActorTypeValues: readonly CohortActorType[] = Object.values(CohortActorType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CohortActorTypeLabels: Record<CohortActorType, string> = {
  [CohortActorType.ADMIN]: 'Admin',
  [CohortActorType.TENANT]: 'Tenant',
  [CohortActorType.VENDOR]: 'Vendor',
};

export function isCohortActorType(value: unknown): value is CohortActorType {
  return (CohortActorTypeValues as readonly unknown[]).includes(value);
}
