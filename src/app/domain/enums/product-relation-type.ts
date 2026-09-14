// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/RecommendationEngine/App/Enums/ProductRelationType.php  (backed by int)

export const ProductRelationType = {
  SIMILAR: 1,
  FREQUENTLY_BOUGHT: 2,
  CURATED: 3,
} as const;

export type ProductRelationType = (typeof ProductRelationType)[keyof typeof ProductRelationType];

export const ProductRelationTypeValues: readonly ProductRelationType[] = Object.values(ProductRelationType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductRelationTypeLabels: Record<ProductRelationType, string> = {
  [ProductRelationType.SIMILAR]: 'Similar',
  [ProductRelationType.FREQUENTLY_BOUGHT]: 'Frequently Bought',
  [ProductRelationType.CURATED]: 'Curated',
};

export function isProductRelationType(value: unknown): value is ProductRelationType {
  return (ProductRelationTypeValues as readonly unknown[]).includes(value);
}
