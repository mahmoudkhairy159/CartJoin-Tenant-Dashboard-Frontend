// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/PaymentStatusCode.php  (backed by int)

export const PaymentStatusCode = {
  PENDING: 1,
  AWAITING_CONFIRMATION: 2,
  PENDING_APPROVAL: 3,
  PAID: 4,
  FAILED: 5,
  REFUNDED: 6,
  PARTIAL_REFUND: 7,
  EXPIRED: 8,
} as const;

export type PaymentStatusCode = (typeof PaymentStatusCode)[keyof typeof PaymentStatusCode];

export const PaymentStatusCodeValues: readonly PaymentStatusCode[] = Object.values(PaymentStatusCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentStatusCodeLabels: Record<PaymentStatusCode, string> = {
  [PaymentStatusCode.PENDING]: 'Pending',
  [PaymentStatusCode.AWAITING_CONFIRMATION]: 'Awaiting Confirmation',
  [PaymentStatusCode.PENDING_APPROVAL]: 'Pending Approval',
  [PaymentStatusCode.PAID]: 'Paid',
  [PaymentStatusCode.FAILED]: 'Failed',
  [PaymentStatusCode.REFUNDED]: 'Refunded',
  [PaymentStatusCode.PARTIAL_REFUND]: 'Partial Refund',
  [PaymentStatusCode.EXPIRED]: 'Expired',
};

export function isPaymentStatusCode(value: unknown): value is PaymentStatusCode {
  return (PaymentStatusCodeValues as readonly unknown[]).includes(value);
}
