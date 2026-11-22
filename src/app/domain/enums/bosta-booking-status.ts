// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/ShippingProvider/App/Enums/BostaBookingStatus.php  (backed by int)

export const BostaBookingStatus = {
  QUEUED: 1,
  SUBMITTING: 2,
  BOOKED: 3,
  REVIEW: 4,
  FAILED: 5,
  CLOSED: 6,
} as const;

export type BostaBookingStatus = (typeof BostaBookingStatus)[keyof typeof BostaBookingStatus];

export const BostaBookingStatusValues: readonly BostaBookingStatus[] = Object.values(BostaBookingStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BostaBookingStatusLabels: Record<BostaBookingStatus, string> = {
  [BostaBookingStatus.QUEUED]: 'Queued',
  [BostaBookingStatus.SUBMITTING]: 'Submitting',
  [BostaBookingStatus.BOOKED]: 'Booked',
  [BostaBookingStatus.REVIEW]: 'Review',
  [BostaBookingStatus.FAILED]: 'Failed',
  [BostaBookingStatus.CLOSED]: 'Closed',
};

export function isBostaBookingStatus(value: unknown): value is BostaBookingStatus {
  return (BostaBookingStatusValues as readonly unknown[]).includes(value);
}
