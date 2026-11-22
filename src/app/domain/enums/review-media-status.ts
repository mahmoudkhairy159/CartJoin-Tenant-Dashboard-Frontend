// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewMediaStatus.php  (backed by int)

export const ReviewMediaStatus = {
  Processing: 1,
  Ready: 2,
  Approved: 3,
  Failed: 4,
} as const;

export type ReviewMediaStatus = (typeof ReviewMediaStatus)[keyof typeof ReviewMediaStatus];

export const ReviewMediaStatusValues: readonly ReviewMediaStatus[] = Object.values(ReviewMediaStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewMediaStatusLabels: Record<ReviewMediaStatus, string> = {
  [ReviewMediaStatus.Processing]: 'Processing',
  [ReviewMediaStatus.Ready]: 'Ready',
  [ReviewMediaStatus.Approved]: 'Approved',
  [ReviewMediaStatus.Failed]: 'Failed',
};

export function isReviewMediaStatus(value: unknown): value is ReviewMediaStatus {
  return (ReviewMediaStatusValues as readonly unknown[]).includes(value);
}
