// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletReconciliationSeverity.php  (backed by int)

export const WalletReconciliationSeverity = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
} as const;

export type WalletReconciliationSeverity = (typeof WalletReconciliationSeverity)[keyof typeof WalletReconciliationSeverity];

export const WalletReconciliationSeverityValues: readonly WalletReconciliationSeverity[] = Object.values(WalletReconciliationSeverity);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletReconciliationSeverityLabels: Record<WalletReconciliationSeverity, string> = {
  [WalletReconciliationSeverity.LOW]: 'Low',
  [WalletReconciliationSeverity.MEDIUM]: 'Medium',
  [WalletReconciliationSeverity.HIGH]: 'High',
  [WalletReconciliationSeverity.CRITICAL]: 'Critical',
};

export function isWalletReconciliationSeverity(value: unknown): value is WalletReconciliationSeverity {
  return (WalletReconciliationSeverityValues as readonly unknown[]).includes(value);
}
