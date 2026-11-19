// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Inventory/App/Enums/InventoryAdjustmentStatus.php  (backed by int)

export const InventoryAdjustmentStatus = {
  PENDING: 1,
  APPLIED: 2,
} as const;

export type InventoryAdjustmentStatus = (typeof InventoryAdjustmentStatus)[keyof typeof InventoryAdjustmentStatus];

export const InventoryAdjustmentStatusValues: readonly InventoryAdjustmentStatus[] = Object.values(InventoryAdjustmentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InventoryAdjustmentStatusLabels: Record<InventoryAdjustmentStatus, string> = {
  [InventoryAdjustmentStatus.PENDING]: 'Pending',
  [InventoryAdjustmentStatus.APPLIED]: 'Applied',
};

export function isInventoryAdjustmentStatus(value: unknown): value is InventoryAdjustmentStatus {
  return (InventoryAdjustmentStatusValues as readonly unknown[]).includes(value);
}
