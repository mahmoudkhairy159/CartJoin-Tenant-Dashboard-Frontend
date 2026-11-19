// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/ProductType.php  (backed by int)

export const ProductType = {
  SIMPLE: 1,
  VARIABLE: 2,
} as const;

export type ProductType = (typeof ProductType)[keyof typeof ProductType];

export const ProductTypeValues: readonly ProductType[] = Object.values(ProductType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductTypeLabels: Record<ProductType, string> = {
  [ProductType.SIMPLE]: 'Simple',
  [ProductType.VARIABLE]: 'Variable',
};

export function isProductType(value: unknown): value is ProductType {
  return (ProductTypeValues as readonly unknown[]).includes(value);
}
