// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Promotion/App/Enums/PromotionRewardKind.php  (backed by int)

export const PromotionRewardKind = {
  Percentage: 1,
  Fixed: 2,
  FreeShipping: 3,
  Custom: 255,
} as const;

export type PromotionRewardKind = (typeof PromotionRewardKind)[keyof typeof PromotionRewardKind];

export const PromotionRewardKindValues: readonly PromotionRewardKind[] = Object.values(PromotionRewardKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PromotionRewardKindLabels: Record<PromotionRewardKind, string> = {
  [PromotionRewardKind.Percentage]: 'Percentage',
  [PromotionRewardKind.Fixed]: 'Fixed',
  [PromotionRewardKind.FreeShipping]: 'Freeshipping',
  [PromotionRewardKind.Custom]: 'Custom',
};

export function isPromotionRewardKind(value: unknown): value is PromotionRewardKind {
  return (PromotionRewardKindValues as readonly unknown[]).includes(value);
}
