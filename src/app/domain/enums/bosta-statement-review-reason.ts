// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/ShippingProvider/App/Enums/BostaStatementReviewReason.php  (backed by int)

export const BostaStatementReviewReason = {
  BOOKING_NOT_FOUND: 1,
  AMBIGUOUS_BOOKING: 2,
  CHARGE_MISMATCH: 3,
  COLLECTION_UNVERIFIED: 4,
  APPROVAL_MISSING: 5,
  TIMING_MISMATCH: 6,
  ALREADY_REMITTED: 7,
  DUPLICATE_COLLECTION: 8,
  TRANSFER_SHORT: 9,
  TRANSFER_OVERAGE: 10,
  INVALID_NET: 11,
} as const;

export type BostaStatementReviewReason = (typeof BostaStatementReviewReason)[keyof typeof BostaStatementReviewReason];

export const BostaStatementReviewReasonValues: readonly BostaStatementReviewReason[] = Object.values(BostaStatementReviewReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BostaStatementReviewReasonLabels: Record<BostaStatementReviewReason, string> = {
  [BostaStatementReviewReason.BOOKING_NOT_FOUND]: 'Booking Not Found',
  [BostaStatementReviewReason.AMBIGUOUS_BOOKING]: 'Ambiguous Booking',
  [BostaStatementReviewReason.CHARGE_MISMATCH]: 'Charge Mismatch',
  [BostaStatementReviewReason.COLLECTION_UNVERIFIED]: 'Collection Unverified',
  [BostaStatementReviewReason.APPROVAL_MISSING]: 'Approval Missing',
  [BostaStatementReviewReason.TIMING_MISMATCH]: 'Timing Mismatch',
  [BostaStatementReviewReason.ALREADY_REMITTED]: 'Already Remitted',
  [BostaStatementReviewReason.DUPLICATE_COLLECTION]: 'Duplicate Collection',
  [BostaStatementReviewReason.TRANSFER_SHORT]: 'Transfer Short',
  [BostaStatementReviewReason.TRANSFER_OVERAGE]: 'Transfer Overage',
  [BostaStatementReviewReason.INVALID_NET]: 'Invalid Net',
};

export function isBostaStatementReviewReason(value: unknown): value is BostaStatementReviewReason {
  return (BostaStatementReviewReasonValues as readonly unknown[]).includes(value);
}
