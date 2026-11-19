// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit b9fd32e8. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Promotion/App/Enums/PromotionConditionKind.php  (backed by int)

export const PromotionConditionKind = {
  Product: 1,
  CartTotalAbove: 2,
  CategoryIn: 3,
  Custom: 255,
} as const;

export type PromotionConditionKind = (typeof PromotionConditionKind)[keyof typeof PromotionConditionKind];

export const PromotionConditionKindValues: readonly PromotionConditionKind[] = Object.values(PromotionConditionKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PromotionConditionKindLabels: Record<PromotionConditionKind, string> = {
  [PromotionConditionKind.Product]: 'Product',
  [PromotionConditionKind.CartTotalAbove]: 'Carttotalabove',
  [PromotionConditionKind.CategoryIn]: 'Categoryin',
  [PromotionConditionKind.Custom]: 'Custom',
};

export function isPromotionConditionKind(value: unknown): value is PromotionConditionKind {
  return (PromotionConditionKindValues as readonly unknown[]).includes(value);
}
