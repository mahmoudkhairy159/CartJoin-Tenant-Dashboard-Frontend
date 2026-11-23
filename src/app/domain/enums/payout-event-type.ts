// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutEventType.php  (backed by int)

export const PayoutEventType = {
  CREATED: 1,
  PROCESSING: 2,
  HELD: 3,
  RELEASED: 4,
  PAID: 5,
  FAILED: 6,
  RETRIED: 7,
  CANCELLED: 8,
  RECOVERED: 9,
  OUTCOME_UNKNOWN: 10,
  EVIDENCE_VERIFIED: 11,
} as const;

export type PayoutEventType = (typeof PayoutEventType)[keyof typeof PayoutEventType];

export const PayoutEventTypeValues: readonly PayoutEventType[] = Object.values(PayoutEventType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutEventTypeLabels: Record<PayoutEventType, string> = {
  [PayoutEventType.CREATED]: 'Created',
  [PayoutEventType.PROCESSING]: 'Processing',
  [PayoutEventType.HELD]: 'Held',
  [PayoutEventType.RELEASED]: 'Released',
  [PayoutEventType.PAID]: 'Paid',
  [PayoutEventType.FAILED]: 'Failed',
  [PayoutEventType.RETRIED]: 'Retried',
  [PayoutEventType.CANCELLED]: 'Cancelled',
  [PayoutEventType.RECOVERED]: 'Recovered',
  [PayoutEventType.OUTCOME_UNKNOWN]: 'Outcome Unknown',
  [PayoutEventType.EVIDENCE_VERIFIED]: 'Evidence Verified',
};

export function isPayoutEventType(value: unknown): value is PayoutEventType {
  return (PayoutEventTypeValues as readonly unknown[]).includes(value);
}
