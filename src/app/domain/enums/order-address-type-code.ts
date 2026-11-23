// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/OrderAddressTypeCode.php  (backed by int)

export const OrderAddressTypeCode = {
  SHIPPING: 1,
  BILLING: 2,
} as const;

export type OrderAddressTypeCode = (typeof OrderAddressTypeCode)[keyof typeof OrderAddressTypeCode];

export const OrderAddressTypeCodeValues: readonly OrderAddressTypeCode[] = Object.values(OrderAddressTypeCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderAddressTypeCodeLabels: Record<OrderAddressTypeCode, string> = {
  [OrderAddressTypeCode.SHIPPING]: 'Shipping',
  [OrderAddressTypeCode.BILLING]: 'Billing',
};

export function isOrderAddressTypeCode(value: unknown): value is OrderAddressTypeCode {
  return (OrderAddressTypeCodeValues as readonly unknown[]).includes(value);
}
