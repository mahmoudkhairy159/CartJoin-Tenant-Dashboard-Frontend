// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Pricing/App/Enums/ProductPriceType.php  (backed by int)

export const ProductPriceType = {
  REGULAR: 1,
  WHOLESALE: 2,
  MEMBER: 3,
} as const;

export type ProductPriceType = (typeof ProductPriceType)[keyof typeof ProductPriceType];

export const ProductPriceTypeValues: readonly ProductPriceType[] = Object.values(ProductPriceType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductPriceTypeLabels: Record<ProductPriceType, string> = {
  [ProductPriceType.REGULAR]: 'Regular',
  [ProductPriceType.WHOLESALE]: 'Wholesale',
  [ProductPriceType.MEMBER]: 'Member',
};

export function isProductPriceType(value: unknown): value is ProductPriceType {
  return (ProductPriceTypeValues as readonly unknown[]).includes(value);
}
