// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/ProductReviewAction.php  (backed by int)

export const ProductReviewAction = {
  SUBMITTED: 1,
  APPROVED: 2,
  REJECTED: 3,
  INVALIDATED: 4,
} as const;

export type ProductReviewAction = (typeof ProductReviewAction)[keyof typeof ProductReviewAction];

export const ProductReviewActionValues: readonly ProductReviewAction[] = Object.values(ProductReviewAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductReviewActionLabels: Record<ProductReviewAction, string> = {
  [ProductReviewAction.SUBMITTED]: 'Submitted',
  [ProductReviewAction.APPROVED]: 'Approved',
  [ProductReviewAction.REJECTED]: 'Rejected',
  [ProductReviewAction.INVALIDATED]: 'Invalidated',
};

export function isProductReviewAction(value: unknown): value is ProductReviewAction {
  return (ProductReviewActionValues as readonly unknown[]).includes(value);
}
