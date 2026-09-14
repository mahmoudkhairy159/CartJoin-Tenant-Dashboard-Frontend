// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardReservationStatus.php  (backed by int)

export const GiftCardReservationStatus = {
  ACTIVE: 1,
  CONSUMED: 2,
  RELEASED: 3,
  EXPIRED: 4,
} as const;

export type GiftCardReservationStatus = (typeof GiftCardReservationStatus)[keyof typeof GiftCardReservationStatus];

export const GiftCardReservationStatusValues: readonly GiftCardReservationStatus[] = Object.values(GiftCardReservationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardReservationStatusLabels: Record<GiftCardReservationStatus, string> = {
  [GiftCardReservationStatus.ACTIVE]: 'Active',
  [GiftCardReservationStatus.CONSUMED]: 'Consumed',
  [GiftCardReservationStatus.RELEASED]: 'Released',
  [GiftCardReservationStatus.EXPIRED]: 'Expired',
};

export function isGiftCardReservationStatus(value: unknown): value is GiftCardReservationStatus {
  return (GiftCardReservationStatusValues as readonly unknown[]).includes(value);
}
