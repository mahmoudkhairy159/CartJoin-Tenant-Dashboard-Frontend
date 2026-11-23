// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutReconciliationStatus.php  (backed by int)

export const PayoutReconciliationStatus = {
  QUEUED: 1,
  MATCHED: 2,
  UNMATCHED: 3,
  DUPLICATE: 4,
  RETURNED: 5,
  MISMATCH: 6,
} as const;

export type PayoutReconciliationStatus = (typeof PayoutReconciliationStatus)[keyof typeof PayoutReconciliationStatus];

export const PayoutReconciliationStatusValues: readonly PayoutReconciliationStatus[] = Object.values(PayoutReconciliationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutReconciliationStatusLabels: Record<PayoutReconciliationStatus, string> = {
  [PayoutReconciliationStatus.QUEUED]: 'Queued',
  [PayoutReconciliationStatus.MATCHED]: 'Matched',
  [PayoutReconciliationStatus.UNMATCHED]: 'Unmatched',
  [PayoutReconciliationStatus.DUPLICATE]: 'Duplicate',
  [PayoutReconciliationStatus.RETURNED]: 'Returned',
  [PayoutReconciliationStatus.MISMATCH]: 'Mismatch',
};

export function isPayoutReconciliationStatus(value: unknown): value is PayoutReconciliationStatus {
  return (PayoutReconciliationStatusValues as readonly unknown[]).includes(value);
}
