// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyReservationStatus.php  (backed by int)

export const LoyaltyReservationStatus = {
  ACTIVE: 1,
  CONSUMED: 2,
  RELEASED: 3,
  EXPIRED: 4,
  SPLIT: 5,
} as const;

export type LoyaltyReservationStatus = (typeof LoyaltyReservationStatus)[keyof typeof LoyaltyReservationStatus];

export const LoyaltyReservationStatusValues: readonly LoyaltyReservationStatus[] = Object.values(LoyaltyReservationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyReservationStatusLabels: Record<LoyaltyReservationStatus, string> = {
  [LoyaltyReservationStatus.ACTIVE]: 'Active',
  [LoyaltyReservationStatus.CONSUMED]: 'Consumed',
  [LoyaltyReservationStatus.RELEASED]: 'Released',
  [LoyaltyReservationStatus.EXPIRED]: 'Expired',
  [LoyaltyReservationStatus.SPLIT]: 'Split',
};

export function isLoyaltyReservationStatus(value: unknown): value is LoyaltyReservationStatus {
  return (LoyaltyReservationStatusValues as readonly unknown[]).includes(value);
}
