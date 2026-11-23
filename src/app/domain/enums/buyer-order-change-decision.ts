// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/BuyerOrderChangeDecision.php  (backed by int)

export const BuyerOrderChangeDecision = {
  PENDING: 1,
  APPROVED: 2,
  DECLINED: 3,
} as const;

export type BuyerOrderChangeDecision = (typeof BuyerOrderChangeDecision)[keyof typeof BuyerOrderChangeDecision];

export const BuyerOrderChangeDecisionValues: readonly BuyerOrderChangeDecision[] = Object.values(BuyerOrderChangeDecision);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BuyerOrderChangeDecisionLabels: Record<BuyerOrderChangeDecision, string> = {
  [BuyerOrderChangeDecision.PENDING]: 'Pending',
  [BuyerOrderChangeDecision.APPROVED]: 'Approved',
  [BuyerOrderChangeDecision.DECLINED]: 'Declined',
};

export function isBuyerOrderChangeDecision(value: unknown): value is BuyerOrderChangeDecision {
  return (BuyerOrderChangeDecisionValues as readonly unknown[]).includes(value);
}
