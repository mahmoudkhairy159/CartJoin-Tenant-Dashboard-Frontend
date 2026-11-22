// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/ShippingProvider/App/Enums/BostaRemittanceReason.php  (backed by int)

export const BostaRemittanceReason = {
  BOOKING_NOT_FOUND: 1,
  AMBIGUOUS_BOOKING: 2,
  CHARGE_MISMATCH: 3,
  COLLECTION_UNVERIFIED: 4,
  APPROVAL_MISSING: 5,
  ALREADY_REMITTED: 6,
  TIMING_MISMATCH: 7,
} as const;

export type BostaRemittanceReason = (typeof BostaRemittanceReason)[keyof typeof BostaRemittanceReason];

export const BostaRemittanceReasonValues: readonly BostaRemittanceReason[] = Object.values(BostaRemittanceReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BostaRemittanceReasonLabels: Record<BostaRemittanceReason, string> = {
  [BostaRemittanceReason.BOOKING_NOT_FOUND]: 'Booking Not Found',
  [BostaRemittanceReason.AMBIGUOUS_BOOKING]: 'Ambiguous Booking',
  [BostaRemittanceReason.CHARGE_MISMATCH]: 'Charge Mismatch',
  [BostaRemittanceReason.COLLECTION_UNVERIFIED]: 'Collection Unverified',
  [BostaRemittanceReason.APPROVAL_MISSING]: 'Approval Missing',
  [BostaRemittanceReason.ALREADY_REMITTED]: 'Already Remitted',
  [BostaRemittanceReason.TIMING_MISMATCH]: 'Timing Mismatch',
};

export function isBostaRemittanceReason(value: unknown): value is BostaRemittanceReason {
  return (BostaRemittanceReasonValues as readonly unknown[]).includes(value);
}
