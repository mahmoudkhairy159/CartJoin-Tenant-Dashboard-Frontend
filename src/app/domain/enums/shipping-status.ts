// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/ShippingStatus.php  (backed by string)

export const ShippingStatus = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  RETURNED: 'returned',
} as const;

export type ShippingStatus = (typeof ShippingStatus)[keyof typeof ShippingStatus];

export const ShippingStatusValues: readonly ShippingStatus[] = Object.values(ShippingStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShippingStatusLabels: Record<ShippingStatus, string> = {
  [ShippingStatus.PENDING]: 'Pending',
  [ShippingStatus.PROCESSING]: 'Processing',
  [ShippingStatus.SHIPPED]: 'Shipped',
  [ShippingStatus.DELIVERED]: 'Delivered',
  [ShippingStatus.RETURNED]: 'Returned',
};

export function isShippingStatus(value: unknown): value is ShippingStatus {
  return (ShippingStatusValues as readonly unknown[]).includes(value);
}
