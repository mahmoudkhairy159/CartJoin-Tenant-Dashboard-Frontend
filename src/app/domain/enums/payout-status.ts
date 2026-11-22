// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutStatus.php  (backed by int)

export const PayoutStatus = {
  PENDING: 1,
  PROCESSING: 2,
  HELD: 3,
  PAID: 4,
  FAILED: 5,
  CANCELLED: 6,
  OUTCOME_UNKNOWN: 7,
} as const;

export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];

export const PayoutStatusValues: readonly PayoutStatus[] = Object.values(PayoutStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutStatusLabels: Record<PayoutStatus, string> = {
  [PayoutStatus.PENDING]: 'Pending',
  [PayoutStatus.PROCESSING]: 'Processing',
  [PayoutStatus.HELD]: 'Held',
  [PayoutStatus.PAID]: 'Paid',
  [PayoutStatus.FAILED]: 'Failed',
  [PayoutStatus.CANCELLED]: 'Cancelled',
  [PayoutStatus.OUTCOME_UNKNOWN]: 'Outcome Unknown',
};

export function isPayoutStatus(value: unknown): value is PayoutStatus {
  return (PayoutStatusValues as readonly unknown[]).includes(value);
}
