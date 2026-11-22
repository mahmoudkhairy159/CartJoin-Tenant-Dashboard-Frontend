// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Refund/App/Enums/RefundStatus.php  (backed by int)

export const RefundStatus = {
  PENDING: 1,
  MANUAL_PENDING: 2,
  SUCCEEDED: 3,
  FAILED: 4,
} as const;

export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];

export const RefundStatusValues: readonly RefundStatus[] = Object.values(RefundStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RefundStatusLabels: Record<RefundStatus, string> = {
  [RefundStatus.PENDING]: 'Pending',
  [RefundStatus.MANUAL_PENDING]: 'Manual Pending',
  [RefundStatus.SUCCEEDED]: 'Succeeded',
  [RefundStatus.FAILED]: 'Failed',
};

export function isRefundStatus(value: unknown): value is RefundStatus {
  return (RefundStatusValues as readonly unknown[]).includes(value);
}
