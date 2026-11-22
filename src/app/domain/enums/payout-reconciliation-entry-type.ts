// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutReconciliationEntryType.php  (backed by int)

export const PayoutReconciliationEntryType = {
  TRANSFER: 1,
  RETURNED: 2,
} as const;

export type PayoutReconciliationEntryType = (typeof PayoutReconciliationEntryType)[keyof typeof PayoutReconciliationEntryType];

export const PayoutReconciliationEntryTypeValues: readonly PayoutReconciliationEntryType[] = Object.values(PayoutReconciliationEntryType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutReconciliationEntryTypeLabels: Record<PayoutReconciliationEntryType, string> = {
  [PayoutReconciliationEntryType.TRANSFER]: 'Transfer',
  [PayoutReconciliationEntryType.RETURNED]: 'Returned',
};

export function isPayoutReconciliationEntryType(value: unknown): value is PayoutReconciliationEntryType {
  return (PayoutReconciliationEntryTypeValues as readonly unknown[]).includes(value);
}
