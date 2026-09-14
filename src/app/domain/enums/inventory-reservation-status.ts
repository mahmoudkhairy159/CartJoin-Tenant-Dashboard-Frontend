// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Inventory/App/Enums/InventoryReservationStatus.php  (backed by int)

export const InventoryReservationStatus = {
  ACTIVE: 1,
  RELEASED: 2,
  CONFIRMED: 3,
} as const;

export type InventoryReservationStatus = (typeof InventoryReservationStatus)[keyof typeof InventoryReservationStatus];

export const InventoryReservationStatusValues: readonly InventoryReservationStatus[] = Object.values(InventoryReservationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InventoryReservationStatusLabels: Record<InventoryReservationStatus, string> = {
  [InventoryReservationStatus.ACTIVE]: 'Active',
  [InventoryReservationStatus.RELEASED]: 'Released',
  [InventoryReservationStatus.CONFIRMED]: 'Confirmed',
};

export function isInventoryReservationStatus(value: unknown): value is InventoryReservationStatus {
  return (InventoryReservationStatusValues as readonly unknown[]).includes(value);
}
