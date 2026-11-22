// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/PaymentStatus.php  (backed by string)

export const OrderPaymentStatus = {
  PENDING: 'pending',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  PENDING_APPROVAL: 'pending_approval',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  PARTIAL_REFUND: 'partial_refund',
  EXPIRED: 'expired',
} as const;

export type OrderPaymentStatus = (typeof OrderPaymentStatus)[keyof typeof OrderPaymentStatus];

export const OrderPaymentStatusValues: readonly OrderPaymentStatus[] = Object.values(OrderPaymentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderPaymentStatusLabels: Record<OrderPaymentStatus, string> = {
  [OrderPaymentStatus.PENDING]: 'Pending',
  [OrderPaymentStatus.AWAITING_CONFIRMATION]: 'Awaiting Confirmation',
  [OrderPaymentStatus.PENDING_APPROVAL]: 'Pending Approval',
  [OrderPaymentStatus.PAID]: 'Paid',
  [OrderPaymentStatus.FAILED]: 'Failed',
  [OrderPaymentStatus.REFUNDED]: 'Refunded',
  [OrderPaymentStatus.PARTIAL_REFUND]: 'Partial Refund',
  [OrderPaymentStatus.EXPIRED]: 'Expired',
};

export function isOrderPaymentStatus(value: unknown): value is OrderPaymentStatus {
  return (OrderPaymentStatusValues as readonly unknown[]).includes(value);
}
