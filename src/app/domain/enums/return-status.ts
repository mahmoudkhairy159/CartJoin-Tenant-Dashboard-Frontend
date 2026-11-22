// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/ReturnStatus.php  (backed by int)

export const ReturnStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
  RECEIVED: 4,
  RESTOCKED: 5,
  REFUNDED: 6,
  EXCHANGED: 7,
  CANCELLED: 8,
  EXPIRED: 9,
} as const;

export type ReturnStatus = (typeof ReturnStatus)[keyof typeof ReturnStatus];

export const ReturnStatusValues: readonly ReturnStatus[] = Object.values(ReturnStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReturnStatusLabels: Record<ReturnStatus, string> = {
  [ReturnStatus.PENDING]: 'Pending',
  [ReturnStatus.APPROVED]: 'Approved',
  [ReturnStatus.REJECTED]: 'Rejected',
  [ReturnStatus.RECEIVED]: 'Received',
  [ReturnStatus.RESTOCKED]: 'Restocked',
  [ReturnStatus.REFUNDED]: 'Refunded',
  [ReturnStatus.EXCHANGED]: 'Exchanged',
  [ReturnStatus.CANCELLED]: 'Cancelled',
  [ReturnStatus.EXPIRED]: 'Expired',
};

export function isReturnStatus(value: unknown): value is ReturnStatus {
  return (ReturnStatusValues as readonly unknown[]).includes(value);
}
