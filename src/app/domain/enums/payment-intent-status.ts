// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/PaymentIntentStatus.php  (backed by string)

export const PaymentIntentStatus = {
  PENDING: 'pending',
  REQUIRES_ACTION: 'requires_action',
  PROCESSING: 'processing',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type PaymentIntentStatus = (typeof PaymentIntentStatus)[keyof typeof PaymentIntentStatus];

export const PaymentIntentStatusValues: readonly PaymentIntentStatus[] = Object.values(PaymentIntentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentIntentStatusLabels: Record<PaymentIntentStatus, string> = {
  [PaymentIntentStatus.PENDING]: 'Pending',
  [PaymentIntentStatus.REQUIRES_ACTION]: 'Requires Action',
  [PaymentIntentStatus.PROCESSING]: 'Processing',
  [PaymentIntentStatus.SUCCEEDED]: 'Succeeded',
  [PaymentIntentStatus.FAILED]: 'Failed',
  [PaymentIntentStatus.CANCELLED]: 'Cancelled',
};

export function isPaymentIntentStatus(value: unknown): value is PaymentIntentStatus {
  return (PaymentIntentStatusValues as readonly unknown[]).includes(value);
}
