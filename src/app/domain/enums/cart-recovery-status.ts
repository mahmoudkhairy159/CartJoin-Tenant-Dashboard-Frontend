// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Cart/App/Enums/CartRecoveryStatus.php  (backed by int)

export const CartRecoveryStatus = {
  PENDING: 1,
  ACCEPTED_TEST: 2,
  SUPPRESSED: 3,
  ATTENTION: 4,
  EXPIRED: 5,
  RETRY: 6,
} as const;

export type CartRecoveryStatus = (typeof CartRecoveryStatus)[keyof typeof CartRecoveryStatus];

export const CartRecoveryStatusValues: readonly CartRecoveryStatus[] = Object.values(CartRecoveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CartRecoveryStatusLabels: Record<CartRecoveryStatus, string> = {
  [CartRecoveryStatus.PENDING]: 'Pending',
  [CartRecoveryStatus.ACCEPTED_TEST]: 'Accepted Test',
  [CartRecoveryStatus.SUPPRESSED]: 'Suppressed',
  [CartRecoveryStatus.ATTENTION]: 'Attention',
  [CartRecoveryStatus.EXPIRED]: 'Expired',
  [CartRecoveryStatus.RETRY]: 'Retry',
};

export function isCartRecoveryStatus(value: unknown): value is CartRecoveryStatus {
  return (CartRecoveryStatusValues as readonly unknown[]).includes(value);
}
