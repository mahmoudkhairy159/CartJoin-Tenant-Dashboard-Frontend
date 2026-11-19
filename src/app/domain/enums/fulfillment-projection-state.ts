// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/FulfillmentProjectionState.php  (backed by int)

export const FulfillmentProjectionState = {
  PENDING: 1,
  BLOCKED: 2,
  COMPLETE: 3,
  RETRY: 4,
  ATTENTION: 5,
} as const;

export type FulfillmentProjectionState = (typeof FulfillmentProjectionState)[keyof typeof FulfillmentProjectionState];

export const FulfillmentProjectionStateValues: readonly FulfillmentProjectionState[] = Object.values(FulfillmentProjectionState);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FulfillmentProjectionStateLabels: Record<FulfillmentProjectionState, string> = {
  [FulfillmentProjectionState.PENDING]: 'Pending',
  [FulfillmentProjectionState.BLOCKED]: 'Blocked',
  [FulfillmentProjectionState.COMPLETE]: 'Complete',
  [FulfillmentProjectionState.RETRY]: 'Retry',
  [FulfillmentProjectionState.ATTENTION]: 'Attention',
};

export function isFulfillmentProjectionState(value: unknown): value is FulfillmentProjectionState {
  return (FulfillmentProjectionStateValues as readonly unknown[]).includes(value);
}
