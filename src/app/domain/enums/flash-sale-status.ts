// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/FlashSale/App/Enums/FlashSaleStatus.php  (backed by int)

export const FlashSaleStatus = {
  DRAFT: 1,
  ACTIVE: 2,
  ENDED: 3,
  CANCELLED: 4,
} as const;

export type FlashSaleStatus = (typeof FlashSaleStatus)[keyof typeof FlashSaleStatus];

export const FlashSaleStatusValues: readonly FlashSaleStatus[] = Object.values(FlashSaleStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FlashSaleStatusLabels: Record<FlashSaleStatus, string> = {
  [FlashSaleStatus.DRAFT]: 'Draft',
  [FlashSaleStatus.ACTIVE]: 'Active',
  [FlashSaleStatus.ENDED]: 'Ended',
  [FlashSaleStatus.CANCELLED]: 'Cancelled',
};

export function isFlashSaleStatus(value: unknown): value is FlashSaleStatus {
  return (FlashSaleStatusValues as readonly unknown[]).includes(value);
}
