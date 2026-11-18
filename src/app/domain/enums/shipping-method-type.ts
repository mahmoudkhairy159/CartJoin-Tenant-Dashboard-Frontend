// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/ShippingMethodType.php  (backed by int)

export const ShippingMethodType = {
  FLAT_RATE: 1,
  WEIGHT_BASED: 2,
  FREE: 3,
  PICKUP: 4,
} as const;

export type ShippingMethodType = (typeof ShippingMethodType)[keyof typeof ShippingMethodType];

export const ShippingMethodTypeValues: readonly ShippingMethodType[] = Object.values(ShippingMethodType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShippingMethodTypeLabels: Record<ShippingMethodType, string> = {
  [ShippingMethodType.FLAT_RATE]: 'Flat Rate',
  [ShippingMethodType.WEIGHT_BASED]: 'Weight Based',
  [ShippingMethodType.FREE]: 'Free',
  [ShippingMethodType.PICKUP]: 'Pickup',
};

export function isShippingMethodType(value: unknown): value is ShippingMethodType {
  return (ShippingMethodTypeValues as readonly unknown[]).includes(value);
}
