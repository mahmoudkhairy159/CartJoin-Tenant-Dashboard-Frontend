// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/MerchantFundingState.php  (backed by int)

export const MerchantFundingState = {
  QUALIFIED: 1,
  UNPAID: 2,
  UNKNOWN_TIME: 3,
  UNKNOWN_PROVENANCE: 4,
  TEST: 5,
} as const;

export type MerchantFundingState = (typeof MerchantFundingState)[keyof typeof MerchantFundingState];

export const MerchantFundingStateValues: readonly MerchantFundingState[] = Object.values(MerchantFundingState);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantFundingStateLabels: Record<MerchantFundingState, string> = {
  [MerchantFundingState.QUALIFIED]: 'Qualified',
  [MerchantFundingState.UNPAID]: 'Unpaid',
  [MerchantFundingState.UNKNOWN_TIME]: 'Unknown Time',
  [MerchantFundingState.UNKNOWN_PROVENANCE]: 'Unknown Provenance',
  [MerchantFundingState.TEST]: 'Test',
};

export function isMerchantFundingState(value: unknown): value is MerchantFundingState {
  return (MerchantFundingStateValues as readonly unknown[]).includes(value);
}
