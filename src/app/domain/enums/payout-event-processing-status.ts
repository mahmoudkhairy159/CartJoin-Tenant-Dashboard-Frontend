// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutEventProcessingStatus.php  (backed by int)

export const PayoutEventProcessingStatus = {
  PROCESSED: 1,
  IGNORED: 2,
  FAILED: 3,
} as const;

export type PayoutEventProcessingStatus = (typeof PayoutEventProcessingStatus)[keyof typeof PayoutEventProcessingStatus];

export const PayoutEventProcessingStatusValues: readonly PayoutEventProcessingStatus[] = Object.values(PayoutEventProcessingStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutEventProcessingStatusLabels: Record<PayoutEventProcessingStatus, string> = {
  [PayoutEventProcessingStatus.PROCESSED]: 'Processed',
  [PayoutEventProcessingStatus.IGNORED]: 'Ignored',
  [PayoutEventProcessingStatus.FAILED]: 'Failed',
};

export function isPayoutEventProcessingStatus(value: unknown): value is PayoutEventProcessingStatus {
  return (PayoutEventProcessingStatusValues as readonly unknown[]).includes(value);
}
