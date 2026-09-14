// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewVoteType.php  (backed by int)

export const ReviewVoteType = {
  HELPFUL: 1,
  NOT_HELPFUL: 2,
} as const;

export type ReviewVoteType = (typeof ReviewVoteType)[keyof typeof ReviewVoteType];

export const ReviewVoteTypeValues: readonly ReviewVoteType[] = Object.values(ReviewVoteType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewVoteTypeLabels: Record<ReviewVoteType, string> = {
  [ReviewVoteType.HELPFUL]: 'Helpful',
  [ReviewVoteType.NOT_HELPFUL]: 'Not Helpful',
};

export function isReviewVoteType(value: unknown): value is ReviewVoteType {
  return (ReviewVoteTypeValues as readonly unknown[]).includes(value);
}
