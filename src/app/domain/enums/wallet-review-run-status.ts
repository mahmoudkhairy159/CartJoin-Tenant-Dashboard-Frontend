// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletReviewRunStatus.php  (backed by int)

export const WalletReviewRunStatus = {
  QUEUED: 1,
  RUNNING: 2,
  COMPLETED: 3,
  FAILED: 4,
} as const;

export type WalletReviewRunStatus = (typeof WalletReviewRunStatus)[keyof typeof WalletReviewRunStatus];

export const WalletReviewRunStatusValues: readonly WalletReviewRunStatus[] = Object.values(WalletReviewRunStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletReviewRunStatusLabels: Record<WalletReviewRunStatus, string> = {
  [WalletReviewRunStatus.QUEUED]: 'Queued',
  [WalletReviewRunStatus.RUNNING]: 'Running',
  [WalletReviewRunStatus.COMPLETED]: 'Completed',
  [WalletReviewRunStatus.FAILED]: 'Failed',
};

export function isWalletReviewRunStatus(value: unknown): value is WalletReviewRunStatus {
  return (WalletReviewRunStatusValues as readonly unknown[]).includes(value);
}
