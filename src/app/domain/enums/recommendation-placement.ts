// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/RecommendationEngine/App/Enums/RecommendationPlacement.php  (backed by int)

export const RecommendationPlacement = {
  PRODUCT_PAGE: 1,
  CART_PAGE: 2,
  HOMEPAGE: 3,
  CHECKOUT_PAGE: 4,
} as const;

export type RecommendationPlacement = (typeof RecommendationPlacement)[keyof typeof RecommendationPlacement];

export const RecommendationPlacementValues: readonly RecommendationPlacement[] = Object.values(RecommendationPlacement);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RecommendationPlacementLabels: Record<RecommendationPlacement, string> = {
  [RecommendationPlacement.PRODUCT_PAGE]: 'Product Page',
  [RecommendationPlacement.CART_PAGE]: 'Cart Page',
  [RecommendationPlacement.HOMEPAGE]: 'Homepage',
  [RecommendationPlacement.CHECKOUT_PAGE]: 'Checkout Page',
};

export function isRecommendationPlacement(value: unknown): value is RecommendationPlacement {
  return (RecommendationPlacementValues as readonly unknown[]).includes(value);
}
