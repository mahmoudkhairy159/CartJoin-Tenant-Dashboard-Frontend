// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/OperationsActorType.php  (backed by int)

export const OperationsActorType = {
  PLATFORM: 1,
  TENANT: 2,
  VENDOR: 3,
  SYSTEM: 4,
  CUSTOMER: 5,
  UNKNOWN: 6,
} as const;

export type OperationsActorType = (typeof OperationsActorType)[keyof typeof OperationsActorType];

export const OperationsActorTypeValues: readonly OperationsActorType[] = Object.values(OperationsActorType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OperationsActorTypeLabels: Record<OperationsActorType, string> = {
  [OperationsActorType.PLATFORM]: 'Platform',
  [OperationsActorType.TENANT]: 'Tenant',
  [OperationsActorType.VENDOR]: 'Vendor',
  [OperationsActorType.SYSTEM]: 'System',
  [OperationsActorType.CUSTOMER]: 'Customer',
  [OperationsActorType.UNKNOWN]: 'Unknown',
};

export function isOperationsActorType(value: unknown): value is OperationsActorType {
  return (OperationsActorTypeValues as readonly unknown[]).includes(value);
}
