// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Inventory/App/Enums/InventoryLocationType.php  (backed by int)

export const InventoryLocationType = {
  WAREHOUSE: 1,
  STORE: 2,
  VIRTUAL: 3,
} as const;

export type InventoryLocationType = (typeof InventoryLocationType)[keyof typeof InventoryLocationType];

export const InventoryLocationTypeValues: readonly InventoryLocationType[] = Object.values(InventoryLocationType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InventoryLocationTypeLabels: Record<InventoryLocationType, string> = {
  [InventoryLocationType.WAREHOUSE]: 'Warehouse',
  [InventoryLocationType.STORE]: 'Store',
  [InventoryLocationType.VIRTUAL]: 'Virtual',
};

export function isInventoryLocationType(value: unknown): value is InventoryLocationType {
  return (InventoryLocationTypeValues as readonly unknown[]).includes(value);
}
