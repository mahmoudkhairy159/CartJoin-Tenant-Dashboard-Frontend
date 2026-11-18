// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ProductQuestionStatus.php  (backed by int)

export const ProductQuestionStatus = {
  PENDING: 1,
  PUBLISHED: 2,
  HIDDEN: 3,
} as const;

export type ProductQuestionStatus = (typeof ProductQuestionStatus)[keyof typeof ProductQuestionStatus];

export const ProductQuestionStatusValues: readonly ProductQuestionStatus[] = Object.values(ProductQuestionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ProductQuestionStatusLabels: Record<ProductQuestionStatus, string> = {
  [ProductQuestionStatus.PENDING]: 'Pending',
  [ProductQuestionStatus.PUBLISHED]: 'Published',
  [ProductQuestionStatus.HIDDEN]: 'Hidden',
};

export function isProductQuestionStatus(value: unknown): value is ProductQuestionStatus {
  return (ProductQuestionStatusValues as readonly unknown[]).includes(value);
}
