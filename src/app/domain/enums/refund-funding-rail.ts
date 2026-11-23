// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Refund/App/Enums/RefundFundingRail.php  (backed by int)

export const RefundFundingRail = {
  EXTERNAL: 1,
  WALLET: 2,
  GIFT_CARD: 3,
} as const;

export type RefundFundingRail = (typeof RefundFundingRail)[keyof typeof RefundFundingRail];

export const RefundFundingRailValues: readonly RefundFundingRail[] = Object.values(RefundFundingRail);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RefundFundingRailLabels: Record<RefundFundingRail, string> = {
  [RefundFundingRail.EXTERNAL]: 'External',
  [RefundFundingRail.WALLET]: 'Wallet',
  [RefundFundingRail.GIFT_CARD]: 'Gift Card',
};

export function isRefundFundingRail(value: unknown): value is RefundFundingRail {
  return (RefundFundingRailValues as readonly unknown[]).includes(value);
}
