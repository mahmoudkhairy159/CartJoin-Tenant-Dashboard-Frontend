// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletLedgerEntryType.php  (backed by int)

export const WalletLedgerEntryType = {
  REFUND_CREDIT: 1,
  REFUND_RESTORATION_CREDIT: 2,
  GOODWILL_CREDIT: 3,
  MANUAL_CREDIT: 4,
  MANUAL_DEBIT: 5,
  CHECKOUT_DEBIT: 6,
  REVERSAL_CREDIT: 7,
  REVERSAL_DEBIT: 8,
  CORRECTION_CREDIT: 9,
  CORRECTION_DEBIT: 10,
  MIGRATION_CREDIT: 11,
  MIGRATION_DEBIT: 12,
  RECOVERY_OFFSET_DEBIT: 13,
  CASHBACK_CREDIT: 14,
  CASHBACK_REVERSAL_DEBIT: 15,
} as const;

export type WalletLedgerEntryType = (typeof WalletLedgerEntryType)[keyof typeof WalletLedgerEntryType];

export const WalletLedgerEntryTypeValues: readonly WalletLedgerEntryType[] = Object.values(WalletLedgerEntryType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletLedgerEntryTypeLabels: Record<WalletLedgerEntryType, string> = {
  [WalletLedgerEntryType.REFUND_CREDIT]: 'Refund Credit',
  [WalletLedgerEntryType.REFUND_RESTORATION_CREDIT]: 'Refund Restoration Credit',
  [WalletLedgerEntryType.GOODWILL_CREDIT]: 'Goodwill Credit',
  [WalletLedgerEntryType.MANUAL_CREDIT]: 'Manual Credit',
  [WalletLedgerEntryType.MANUAL_DEBIT]: 'Manual Debit',
  [WalletLedgerEntryType.CHECKOUT_DEBIT]: 'Checkout Debit',
  [WalletLedgerEntryType.REVERSAL_CREDIT]: 'Reversal Credit',
  [WalletLedgerEntryType.REVERSAL_DEBIT]: 'Reversal Debit',
  [WalletLedgerEntryType.CORRECTION_CREDIT]: 'Correction Credit',
  [WalletLedgerEntryType.CORRECTION_DEBIT]: 'Correction Debit',
  [WalletLedgerEntryType.MIGRATION_CREDIT]: 'Migration Credit',
  [WalletLedgerEntryType.MIGRATION_DEBIT]: 'Migration Debit',
  [WalletLedgerEntryType.RECOVERY_OFFSET_DEBIT]: 'Recovery Offset Debit',
  [WalletLedgerEntryType.CASHBACK_CREDIT]: 'Cashback Credit',
  [WalletLedgerEntryType.CASHBACK_REVERSAL_DEBIT]: 'Cashback Reversal Debit',
};

export function isWalletLedgerEntryType(value: unknown): value is WalletLedgerEntryType {
  return (WalletLedgerEntryTypeValues as readonly unknown[]).includes(value);
}
