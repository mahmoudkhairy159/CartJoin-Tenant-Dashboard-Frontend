// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/ReturnRefundProgress.php  (backed by int)

export const ReturnRefundProgress = {
  PENDING: 1,
  PARTIAL: 2,
  ATTENTION: 3,
  SETTLED: 4,
} as const;

export type ReturnRefundProgress = (typeof ReturnRefundProgress)[keyof typeof ReturnRefundProgress];

export const ReturnRefundProgressValues: readonly ReturnRefundProgress[] = Object.values(ReturnRefundProgress);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReturnRefundProgressLabels: Record<ReturnRefundProgress, string> = {
  [ReturnRefundProgress.PENDING]: 'Pending',
  [ReturnRefundProgress.PARTIAL]: 'Partial',
  [ReturnRefundProgress.ATTENTION]: 'Attention',
  [ReturnRefundProgress.SETTLED]: 'Settled',
};

export function isReturnRefundProgress(value: unknown): value is ReturnRefundProgress {
  return (ReturnRefundProgressValues as readonly unknown[]).includes(value);
}
