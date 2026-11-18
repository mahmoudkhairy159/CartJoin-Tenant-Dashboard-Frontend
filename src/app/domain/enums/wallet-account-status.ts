// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletAccountStatus.php  (backed by int)

export const WalletAccountStatus = {
  ACTIVE: 1,
  FROZEN: 2,
  CLOSING: 3,
  CLOSED: 4,
} as const;

export type WalletAccountStatus = (typeof WalletAccountStatus)[keyof typeof WalletAccountStatus];

export const WalletAccountStatusValues: readonly WalletAccountStatus[] = Object.values(WalletAccountStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletAccountStatusLabels: Record<WalletAccountStatus, string> = {
  [WalletAccountStatus.ACTIVE]: 'Active',
  [WalletAccountStatus.FROZEN]: 'Frozen',
  [WalletAccountStatus.CLOSING]: 'Closing',
  [WalletAccountStatus.CLOSED]: 'Closed',
};

export function isWalletAccountStatus(value: unknown): value is WalletAccountStatus {
  return (WalletAccountStatusValues as readonly unknown[]).includes(value);
}
