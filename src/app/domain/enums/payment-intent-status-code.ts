// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/PaymentIntentStatusCode.php  (backed by int)

export const PaymentIntentStatusCode = {
  PENDING: 1,
  REQUIRES_ACTION: 2,
  PROCESSING: 3,
  SUCCEEDED: 4,
  FAILED: 5,
  CANCELLED: 6,
} as const;

export type PaymentIntentStatusCode = (typeof PaymentIntentStatusCode)[keyof typeof PaymentIntentStatusCode];

export const PaymentIntentStatusCodeValues: readonly PaymentIntentStatusCode[] = Object.values(PaymentIntentStatusCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentIntentStatusCodeLabels: Record<PaymentIntentStatusCode, string> = {
  [PaymentIntentStatusCode.PENDING]: 'Pending',
  [PaymentIntentStatusCode.REQUIRES_ACTION]: 'Requires Action',
  [PaymentIntentStatusCode.PROCESSING]: 'Processing',
  [PaymentIntentStatusCode.SUCCEEDED]: 'Succeeded',
  [PaymentIntentStatusCode.FAILED]: 'Failed',
  [PaymentIntentStatusCode.CANCELLED]: 'Cancelled',
};

export function isPaymentIntentStatusCode(value: unknown): value is PaymentIntentStatusCode {
  return (PaymentIntentStatusCodeValues as readonly unknown[]).includes(value);
}
