// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletExportStatus.php  (backed by int)

export const WalletExportStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type WalletExportStatus = (typeof WalletExportStatus)[keyof typeof WalletExportStatus];

export const WalletExportStatusValues: readonly WalletExportStatus[] = Object.values(WalletExportStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletExportStatusLabels: Record<WalletExportStatus, string> = {
  [WalletExportStatus.QUEUED]: 'Queued',
  [WalletExportStatus.PROCESSING]: 'Processing',
  [WalletExportStatus.COMPLETED]: 'Completed',
  [WalletExportStatus.FAILED]: 'Failed',
  [WalletExportStatus.EXPIRED]: 'Expired',
};

export function isWalletExportStatus(value: unknown): value is WalletExportStatus {
  return (WalletExportStatusValues as readonly unknown[]).includes(value);
}
