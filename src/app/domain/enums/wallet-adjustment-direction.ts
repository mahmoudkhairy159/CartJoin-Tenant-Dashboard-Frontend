// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletAdjustmentDirection.php  (backed by int)

export const WalletAdjustmentDirection = {
  CREDIT: 1,
  DEBIT: 2,
} as const;

export type WalletAdjustmentDirection = (typeof WalletAdjustmentDirection)[keyof typeof WalletAdjustmentDirection];

export const WalletAdjustmentDirectionValues: readonly WalletAdjustmentDirection[] = Object.values(WalletAdjustmentDirection);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletAdjustmentDirectionLabels: Record<WalletAdjustmentDirection, string> = {
  [WalletAdjustmentDirection.CREDIT]: 'Credit',
  [WalletAdjustmentDirection.DEBIT]: 'Debit',
};

export function isWalletAdjustmentDirection(value: unknown): value is WalletAdjustmentDirection {
  return (WalletAdjustmentDirectionValues as readonly unknown[]).includes(value);
}
