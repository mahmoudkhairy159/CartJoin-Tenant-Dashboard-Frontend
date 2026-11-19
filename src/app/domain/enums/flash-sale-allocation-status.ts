// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/FlashSale/App/Enums/FlashSaleAllocationStatus.php  (backed by int)

export const FlashSaleAllocationStatus = {
  HELD: 1,
  COD_ACCEPTED: 2,
  CAPTURED: 3,
  RELEASED: 4,
} as const;

export type FlashSaleAllocationStatus = (typeof FlashSaleAllocationStatus)[keyof typeof FlashSaleAllocationStatus];

export const FlashSaleAllocationStatusValues: readonly FlashSaleAllocationStatus[] = Object.values(FlashSaleAllocationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FlashSaleAllocationStatusLabels: Record<FlashSaleAllocationStatus, string> = {
  [FlashSaleAllocationStatus.HELD]: 'Held',
  [FlashSaleAllocationStatus.COD_ACCEPTED]: 'Cod Accepted',
  [FlashSaleAllocationStatus.CAPTURED]: 'Captured',
  [FlashSaleAllocationStatus.RELEASED]: 'Released',
};

export function isFlashSaleAllocationStatus(value: unknown): value is FlashSaleAllocationStatus {
  return (FlashSaleAllocationStatusValues as readonly unknown[]).includes(value);
}
