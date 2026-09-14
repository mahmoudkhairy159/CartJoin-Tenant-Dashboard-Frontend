// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletHoldStatus.php  (backed by int)

export const WalletHoldStatus = {
  ACTIVE: 1,
  CAPTURED: 2,
  RELEASED: 3,
  EXPIRED: 4,
  SPLIT: 5,
} as const;

export type WalletHoldStatus = (typeof WalletHoldStatus)[keyof typeof WalletHoldStatus];

export const WalletHoldStatusValues: readonly WalletHoldStatus[] = Object.values(WalletHoldStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletHoldStatusLabels: Record<WalletHoldStatus, string> = {
  [WalletHoldStatus.ACTIVE]: 'Active',
  [WalletHoldStatus.CAPTURED]: 'Captured',
  [WalletHoldStatus.RELEASED]: 'Released',
  [WalletHoldStatus.EXPIRED]: 'Expired',
  [WalletHoldStatus.SPLIT]: 'Split',
};

export function isWalletHoldStatus(value: unknown): value is WalletHoldStatus {
  return (WalletHoldStatusValues as readonly unknown[]).includes(value);
}
