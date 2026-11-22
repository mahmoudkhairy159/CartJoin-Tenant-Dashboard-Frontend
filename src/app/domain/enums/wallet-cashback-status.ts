// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletCashbackStatus.php  (backed by int)

export const WalletCashbackStatus = {
  PENDING: 1,
  POSTED: 2,
  RECOVERY: 3,
} as const;

export type WalletCashbackStatus = (typeof WalletCashbackStatus)[keyof typeof WalletCashbackStatus];

export const WalletCashbackStatusValues: readonly WalletCashbackStatus[] = Object.values(WalletCashbackStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletCashbackStatusLabels: Record<WalletCashbackStatus, string> = {
  [WalletCashbackStatus.PENDING]: 'Pending',
  [WalletCashbackStatus.POSTED]: 'Posted',
  [WalletCashbackStatus.RECOVERY]: 'Recovery',
};

export function isWalletCashbackStatus(value: unknown): value is WalletCashbackStatus {
  return (WalletCashbackStatusValues as readonly unknown[]).includes(value);
}
