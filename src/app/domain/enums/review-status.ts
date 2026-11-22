// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewStatus.php  (backed by int)

export const ReviewStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
  HIDDEN: 4,
} as const;

export type ReviewStatus = (typeof ReviewStatus)[keyof typeof ReviewStatus];

export const ReviewStatusValues: readonly ReviewStatus[] = Object.values(ReviewStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewStatusLabels: Record<ReviewStatus, string> = {
  [ReviewStatus.PENDING]: 'Pending',
  [ReviewStatus.APPROVED]: 'Approved',
  [ReviewStatus.REJECTED]: 'Rejected',
  [ReviewStatus.HIDDEN]: 'Hidden',
};

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return (ReviewStatusValues as readonly unknown[]).includes(value);
}
