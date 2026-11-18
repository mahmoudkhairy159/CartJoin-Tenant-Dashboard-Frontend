// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletAdjustmentStatus.php  (backed by int)

export const WalletAdjustmentStatus = {
  PENDING: 1,
  APPROVED: 2,
  POSTED: 3,
  REJECTED: 4,
  EXPIRED: 5,
  FAILED: 6,
} as const;

export type WalletAdjustmentStatus = (typeof WalletAdjustmentStatus)[keyof typeof WalletAdjustmentStatus];

export const WalletAdjustmentStatusValues: readonly WalletAdjustmentStatus[] = Object.values(WalletAdjustmentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletAdjustmentStatusLabels: Record<WalletAdjustmentStatus, string> = {
  [WalletAdjustmentStatus.PENDING]: 'Pending',
  [WalletAdjustmentStatus.APPROVED]: 'Approved',
  [WalletAdjustmentStatus.POSTED]: 'Posted',
  [WalletAdjustmentStatus.REJECTED]: 'Rejected',
  [WalletAdjustmentStatus.EXPIRED]: 'Expired',
  [WalletAdjustmentStatus.FAILED]: 'Failed',
};

export function isWalletAdjustmentStatus(value: unknown): value is WalletAdjustmentStatus {
  return (WalletAdjustmentStatusValues as readonly unknown[]).includes(value);
}
