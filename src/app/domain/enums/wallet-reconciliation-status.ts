// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletReconciliationStatus.php  (backed by int)

export const WalletReconciliationStatus = {
  OPEN: 1,
  INVESTIGATING: 2,
  RESOLVED: 3,
  DISMISSED: 4,
} as const;

export type WalletReconciliationStatus = (typeof WalletReconciliationStatus)[keyof typeof WalletReconciliationStatus];

export const WalletReconciliationStatusValues: readonly WalletReconciliationStatus[] = Object.values(WalletReconciliationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletReconciliationStatusLabels: Record<WalletReconciliationStatus, string> = {
  [WalletReconciliationStatus.OPEN]: 'Open',
  [WalletReconciliationStatus.INVESTIGATING]: 'Investigating',
  [WalletReconciliationStatus.RESOLVED]: 'Resolved',
  [WalletReconciliationStatus.DISMISSED]: 'Dismissed',
};

export function isWalletReconciliationStatus(value: unknown): value is WalletReconciliationStatus {
  return (WalletReconciliationStatusValues as readonly unknown[]).includes(value);
}
