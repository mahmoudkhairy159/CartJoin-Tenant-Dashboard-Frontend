// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/ShipmentStatus.php  (backed by int)

export const ShipmentStatus = {
  PENDING: 1,
  PICKED: 2,
  PACKED: 3,
  DISPATCHED: 4,
  IN_TRANSIT: 5,
  DELIVERED: 6,
  RETURNED: 7,
} as const;

export type ShipmentStatus = (typeof ShipmentStatus)[keyof typeof ShipmentStatus];

export const ShipmentStatusValues: readonly ShipmentStatus[] = Object.values(ShipmentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShipmentStatusLabels: Record<ShipmentStatus, string> = {
  [ShipmentStatus.PENDING]: 'Pending',
  [ShipmentStatus.PICKED]: 'Picked',
  [ShipmentStatus.PACKED]: 'Packed',
  [ShipmentStatus.DISPATCHED]: 'Dispatched',
  [ShipmentStatus.IN_TRANSIT]: 'In Transit',
  [ShipmentStatus.DELIVERED]: 'Delivered',
  [ShipmentStatus.RETURNED]: 'Returned',
};

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
  return (ShipmentStatusValues as readonly unknown[]).includes(value);
}
