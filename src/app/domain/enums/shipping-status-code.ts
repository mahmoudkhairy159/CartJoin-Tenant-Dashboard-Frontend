// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/ShippingStatusCode.php  (backed by int)

export const ShippingStatusCode = {
  PENDING: 1,
  PROCESSING: 2,
  SHIPPED: 3,
  DELIVERED: 4,
  RETURNED: 5,
} as const;

export type ShippingStatusCode = (typeof ShippingStatusCode)[keyof typeof ShippingStatusCode];

export const ShippingStatusCodeValues: readonly ShippingStatusCode[] = Object.values(ShippingStatusCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShippingStatusCodeLabels: Record<ShippingStatusCode, string> = {
  [ShippingStatusCode.PENDING]: 'Pending',
  [ShippingStatusCode.PROCESSING]: 'Processing',
  [ShippingStatusCode.SHIPPED]: 'Shipped',
  [ShippingStatusCode.DELIVERED]: 'Delivered',
  [ShippingStatusCode.RETURNED]: 'Returned',
};

export function isShippingStatusCode(value: unknown): value is ShippingStatusCode {
  return (ShippingStatusCodeValues as readonly unknown[]).includes(value);
}
