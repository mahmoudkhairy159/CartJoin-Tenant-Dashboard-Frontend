// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/OrderStatusCode.php  (backed by int)

export const OrderStatusCode = {
  PENDING: 1,
  CONFIRMED: 2,
  PROCESSING: 3,
  SHIPPED: 4,
  DELIVERED: 5,
  CANCELLED: 6,
  REFUND_REQUESTED: 7,
  REFUNDED: 8,
} as const;

export type OrderStatusCode = (typeof OrderStatusCode)[keyof typeof OrderStatusCode];

export const OrderStatusCodeValues: readonly OrderStatusCode[] = Object.values(OrderStatusCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderStatusCodeLabels: Record<OrderStatusCode, string> = {
  [OrderStatusCode.PENDING]: 'Pending',
  [OrderStatusCode.CONFIRMED]: 'Confirmed',
  [OrderStatusCode.PROCESSING]: 'Processing',
  [OrderStatusCode.SHIPPED]: 'Shipped',
  [OrderStatusCode.DELIVERED]: 'Delivered',
  [OrderStatusCode.CANCELLED]: 'Cancelled',
  [OrderStatusCode.REFUND_REQUESTED]: 'Refund Requested',
  [OrderStatusCode.REFUNDED]: 'Refunded',
};

export function isOrderStatusCode(value: unknown): value is OrderStatusCode {
  return (OrderStatusCodeValues as readonly unknown[]).includes(value);
}
