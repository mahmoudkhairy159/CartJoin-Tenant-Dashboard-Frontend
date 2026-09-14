// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementStatus.php  (backed by int)

export const SettlementStatus = {
  GENERATING: 1,
  CLOSED: 2,
  APPROVED: 3,
  PAYOUT_PENDING: 4,
  PAID: 5,
  DISPUTED: 6,
  FAILED: 7,
} as const;

export type SettlementStatus = (typeof SettlementStatus)[keyof typeof SettlementStatus];

export const SettlementStatusValues: readonly SettlementStatus[] = Object.values(SettlementStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementStatusLabels: Record<SettlementStatus, string> = {
  [SettlementStatus.GENERATING]: 'Generating',
  [SettlementStatus.CLOSED]: 'Closed',
  [SettlementStatus.APPROVED]: 'Approved',
  [SettlementStatus.PAYOUT_PENDING]: 'Payout Pending',
  [SettlementStatus.PAID]: 'Paid',
  [SettlementStatus.DISPUTED]: 'Disputed',
  [SettlementStatus.FAILED]: 'Failed',
};

export function isSettlementStatus(value: unknown): value is SettlementStatus {
  return (SettlementStatusValues as readonly unknown[]).includes(value);
}
