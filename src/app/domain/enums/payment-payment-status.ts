// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/PaymentStatus.php  (backed by string)

export const PaymentPaymentStatus = {
  PENDING: 'pending',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  PENDING_APPROVAL: 'pending_approval',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  PARTIAL_REFUND: 'partial_refund',
  EXPIRED: 'expired',
} as const;

export type PaymentPaymentStatus = (typeof PaymentPaymentStatus)[keyof typeof PaymentPaymentStatus];

export const PaymentPaymentStatusValues: readonly PaymentPaymentStatus[] = Object.values(PaymentPaymentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentPaymentStatusLabels: Record<PaymentPaymentStatus, string> = {
  [PaymentPaymentStatus.PENDING]: 'Pending',
  [PaymentPaymentStatus.AWAITING_CONFIRMATION]: 'Awaiting Confirmation',
  [PaymentPaymentStatus.PENDING_APPROVAL]: 'Pending Approval',
  [PaymentPaymentStatus.PAID]: 'Paid',
  [PaymentPaymentStatus.FAILED]: 'Failed',
  [PaymentPaymentStatus.REFUNDED]: 'Refunded',
  [PaymentPaymentStatus.PARTIAL_REFUND]: 'Partial Refund',
  [PaymentPaymentStatus.EXPIRED]: 'Expired',
};

export function isPaymentPaymentStatus(value: unknown): value is PaymentPaymentStatus {
  return (PaymentPaymentStatusValues as readonly unknown[]).includes(value);
}
