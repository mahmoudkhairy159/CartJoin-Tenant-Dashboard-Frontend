// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletAuditOutcome.php  (backed by int)

export const WalletAuditOutcome = {
  SUCCEEDED: 1,
  DENIED: 2,
  FAILED: 3,
} as const;

export type WalletAuditOutcome = (typeof WalletAuditOutcome)[keyof typeof WalletAuditOutcome];

export const WalletAuditOutcomeValues: readonly WalletAuditOutcome[] = Object.values(WalletAuditOutcome);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletAuditOutcomeLabels: Record<WalletAuditOutcome, string> = {
  [WalletAuditOutcome.SUCCEEDED]: 'Succeeded',
  [WalletAuditOutcome.DENIED]: 'Denied',
  [WalletAuditOutcome.FAILED]: 'Failed',
};

export function isWalletAuditOutcome(value: unknown): value is WalletAuditOutcome {
  return (WalletAuditOutcomeValues as readonly unknown[]).includes(value);
}
