// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Refund/App/Enums/RefundDestination.php  (backed by int)

export const RefundDestination = {
  ORIGINAL_PAYMENT: 1,
  WALLET: 2,
} as const;

export type RefundDestination = (typeof RefundDestination)[keyof typeof RefundDestination];

export const RefundDestinationValues: readonly RefundDestination[] = Object.values(RefundDestination);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RefundDestinationLabels: Record<RefundDestination, string> = {
  [RefundDestination.ORIGINAL_PAYMENT]: 'Original Payment',
  [RefundDestination.WALLET]: 'Wallet',
};

export function isRefundDestination(value: unknown): value is RefundDestination {
  return (RefundDestinationValues as readonly unknown[]).includes(value);
}
