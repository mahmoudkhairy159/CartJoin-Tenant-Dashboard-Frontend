// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Inventory/App/Enums/InventoryReleaseBlockReason.php  (backed by int)

export const InventoryReleaseBlockReason = {
  PHYSICAL_OBLIGATION: 1,
} as const;

export type InventoryReleaseBlockReason = (typeof InventoryReleaseBlockReason)[keyof typeof InventoryReleaseBlockReason];

export const InventoryReleaseBlockReasonValues: readonly InventoryReleaseBlockReason[] = Object.values(InventoryReleaseBlockReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InventoryReleaseBlockReasonLabels: Record<InventoryReleaseBlockReason, string> = {
  [InventoryReleaseBlockReason.PHYSICAL_OBLIGATION]: 'Physical Obligation',
};

export function isInventoryReleaseBlockReason(value: unknown): value is InventoryReleaseBlockReason {
  return (InventoryReleaseBlockReasonValues as readonly unknown[]).includes(value);
}
