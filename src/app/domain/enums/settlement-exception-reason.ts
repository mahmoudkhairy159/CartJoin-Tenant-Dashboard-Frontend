// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementExceptionReason.php  (backed by int)

export const SettlementExceptionReason = {
  FUNDED_CAPTURE: 1,
  ZERO_BUYER_PAID_SUBSIDY: 2,
  UNPROVEN_REFUND_OWNERSHIP: 3,
  UNPROVEN_REFUND_TIMING: 4,
  INVALID_REFUND_LINE: 5,
  UNPROVEN_FEE_REVERSAL: 6,
  UNPROVEN_COD_CUSTODY: 7,
  UNPROVEN_COD_REFUND_PAYER: 8,
  OVERLAPPING_CHARGEBACK_REFUND: 9,
  COD_REFUND_ALLOCATION_MISMATCH: 10,
  UNALLOCATED_SHARED_CHARGEBACK: 11,
} as const;

export type SettlementExceptionReason = (typeof SettlementExceptionReason)[keyof typeof SettlementExceptionReason];

export const SettlementExceptionReasonValues: readonly SettlementExceptionReason[] = Object.values(SettlementExceptionReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementExceptionReasonLabels: Record<SettlementExceptionReason, string> = {
  [SettlementExceptionReason.FUNDED_CAPTURE]: 'Funded Capture',
  [SettlementExceptionReason.ZERO_BUYER_PAID_SUBSIDY]: 'Zero Buyer Paid Subsidy',
  [SettlementExceptionReason.UNPROVEN_REFUND_OWNERSHIP]: 'Unproven Refund Ownership',
  [SettlementExceptionReason.UNPROVEN_REFUND_TIMING]: 'Unproven Refund Timing',
  [SettlementExceptionReason.INVALID_REFUND_LINE]: 'Invalid Refund Line',
  [SettlementExceptionReason.UNPROVEN_FEE_REVERSAL]: 'Unproven Fee Reversal',
  [SettlementExceptionReason.UNPROVEN_COD_CUSTODY]: 'Unproven Cod Custody',
  [SettlementExceptionReason.UNPROVEN_COD_REFUND_PAYER]: 'Unproven Cod Refund Payer',
  [SettlementExceptionReason.OVERLAPPING_CHARGEBACK_REFUND]: 'Overlapping Chargeback Refund',
  [SettlementExceptionReason.COD_REFUND_ALLOCATION_MISMATCH]: 'Cod Refund Allocation Mismatch',
  [SettlementExceptionReason.UNALLOCATED_SHARED_CHARGEBACK]: 'Unallocated Shared Chargeback',
};

export function isSettlementExceptionReason(value: unknown): value is SettlementExceptionReason {
  return (SettlementExceptionReasonValues as readonly unknown[]).includes(value);
}
