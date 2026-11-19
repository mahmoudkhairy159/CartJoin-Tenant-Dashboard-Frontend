// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/ProductReviewActorType.php  (backed by int)

export const ProductReviewActorType = {
  PLATFORM: 1,
  TENANT: 2,
  VENDOR: 3,
  SYSTEM: 4,
  UNKNOWN: 5,
} as const;

export type ProductReviewActorType = (typeof ProductReviewActorType)[keyof typeof ProductReviewActorType];

export const ProductReviewActorTypeValues: readonly ProductReviewActorType[] = Object.values(ProductReviewActorType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductReviewActorTypeLabels: Record<ProductReviewActorType, string> = {
  [ProductReviewActorType.PLATFORM]: 'Platform',
  [ProductReviewActorType.TENANT]: 'Tenant',
  [ProductReviewActorType.VENDOR]: 'Vendor',
  [ProductReviewActorType.SYSTEM]: 'System',
  [ProductReviewActorType.UNKNOWN]: 'Unknown',
};

export function isProductReviewActorType(value: unknown): value is ProductReviewActorType {
  return (ProductReviewActorTypeValues as readonly unknown[]).includes(value);
}
