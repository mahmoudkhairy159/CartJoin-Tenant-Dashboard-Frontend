// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/ProductStatus.php  (backed by int)

export const ProductStatus = {
  DRAFT: 1,
  ACTIVE: 2,
  INACTIVE: 3,
  ARCHIVED: 4,
  UNDER_REVIEW: 5,
} as const;

export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const ProductStatusValues: readonly ProductStatus[] = Object.values(ProductStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductStatusLabels: Record<ProductStatus, string> = {
  [ProductStatus.DRAFT]: 'Draft',
  [ProductStatus.ACTIVE]: 'Active',
  [ProductStatus.INACTIVE]: 'Inactive',
  [ProductStatus.ARCHIVED]: 'Archived',
  [ProductStatus.UNDER_REVIEW]: 'Under Review',
};

export function isProductStatus(value: unknown): value is ProductStatus {
  return (ProductStatusValues as readonly unknown[]).includes(value);
}
