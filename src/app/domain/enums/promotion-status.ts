// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Promotion/App/Enums/PromotionStatus.php  (backed by int)

export const PromotionStatus = {
  DRAFT: 1,
  ACTIVE: 2,
  ENDED: 3,
  CANCELLED: 4,
} as const;

export type PromotionStatus = (typeof PromotionStatus)[keyof typeof PromotionStatus];

export const PromotionStatusValues: readonly PromotionStatus[] = Object.values(PromotionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PromotionStatusLabels: Record<PromotionStatus, string> = {
  [PromotionStatus.DRAFT]: 'Draft',
  [PromotionStatus.ACTIVE]: 'Active',
  [PromotionStatus.ENDED]: 'Ended',
  [PromotionStatus.CANCELLED]: 'Cancelled',
};

export function isPromotionStatus(value: unknown): value is PromotionStatus {
  return (PromotionStatusValues as readonly unknown[]).includes(value);
}
