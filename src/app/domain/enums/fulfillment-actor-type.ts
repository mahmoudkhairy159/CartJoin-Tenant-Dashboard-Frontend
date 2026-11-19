// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/FulfillmentActorType.php  (backed by int)

export const FulfillmentActorType = {
  PLATFORM: 1,
  TENANT: 2,
  VENDOR: 3,
  SYSTEM: 4,
  UNKNOWN: 5,
} as const;

export type FulfillmentActorType = (typeof FulfillmentActorType)[keyof typeof FulfillmentActorType];

export const FulfillmentActorTypeValues: readonly FulfillmentActorType[] = Object.values(FulfillmentActorType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FulfillmentActorTypeLabels: Record<FulfillmentActorType, string> = {
  [FulfillmentActorType.PLATFORM]: 'Platform',
  [FulfillmentActorType.TENANT]: 'Tenant',
  [FulfillmentActorType.VENDOR]: 'Vendor',
  [FulfillmentActorType.SYSTEM]: 'System',
  [FulfillmentActorType.UNKNOWN]: 'Unknown',
};

export function isFulfillmentActorType(value: unknown): value is FulfillmentActorType {
  return (FulfillmentActorTypeValues as readonly unknown[]).includes(value);
}
