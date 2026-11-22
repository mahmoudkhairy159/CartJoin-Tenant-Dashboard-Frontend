// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementExceptionReviewAction.php  (backed by int)

export const SettlementExceptionReviewAction = {
  ACKNOWLEDGE: 1,
  RECHECK: 2,
  APPROVE_SUBSIDY: 3,
} as const;

export type SettlementExceptionReviewAction = (typeof SettlementExceptionReviewAction)[keyof typeof SettlementExceptionReviewAction];

export const SettlementExceptionReviewActionValues: readonly SettlementExceptionReviewAction[] = Object.values(SettlementExceptionReviewAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementExceptionReviewActionLabels: Record<SettlementExceptionReviewAction, string> = {
  [SettlementExceptionReviewAction.ACKNOWLEDGE]: 'Acknowledge',
  [SettlementExceptionReviewAction.RECHECK]: 'Recheck',
  [SettlementExceptionReviewAction.APPROVE_SUBSIDY]: 'Approve Subsidy',
};

export function isSettlementExceptionReviewAction(value: unknown): value is SettlementExceptionReviewAction {
  return (SettlementExceptionReviewActionValues as readonly unknown[]).includes(value);
}
