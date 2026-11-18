// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Inventory/App/Enums/InventoryMovementType.php  (backed by int)

export const InventoryMovementType = {
  IN: 1,
  OUT: 2,
  TRANSFER: 3,
  ADJUSTMENT: 4,
  RETURN: 5,
  TRANSFER_IN: 6,
  TRANSFER_OUT: 7,
  ADJUSTMENT_IN: 8,
  ADJUSTMENT_OUT: 9,
} as const;

export type InventoryMovementType = (typeof InventoryMovementType)[keyof typeof InventoryMovementType];

export const InventoryMovementTypeValues: readonly InventoryMovementType[] = Object.values(InventoryMovementType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InventoryMovementTypeLabels: Record<InventoryMovementType, string> = {
  [InventoryMovementType.IN]: 'In',
  [InventoryMovementType.OUT]: 'Out',
  [InventoryMovementType.TRANSFER]: 'Transfer',
  [InventoryMovementType.ADJUSTMENT]: 'Adjustment',
  [InventoryMovementType.RETURN]: 'Return',
  [InventoryMovementType.TRANSFER_IN]: 'Transfer In',
  [InventoryMovementType.TRANSFER_OUT]: 'Transfer Out',
  [InventoryMovementType.ADJUSTMENT_IN]: 'Adjustment In',
  [InventoryMovementType.ADJUSTMENT_OUT]: 'Adjustment Out',
};

export function isInventoryMovementType(value: unknown): value is InventoryMovementType {
  return (InventoryMovementTypeValues as readonly unknown[]).includes(value);
}
