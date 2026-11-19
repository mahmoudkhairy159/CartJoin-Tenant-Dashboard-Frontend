// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewReminderStatus.php  (backed by int)

export const ReviewReminderStatus = {
  PENDING: 1,
  IN_APP_AVAILABLE: 2,
  ACCEPTED_TEST: 3,
  SUPPRESSED: 4,
  RETRY: 5,
  ATTENTION: 6,
  EXPIRED: 7,
} as const;

export type ReviewReminderStatus = (typeof ReviewReminderStatus)[keyof typeof ReviewReminderStatus];

export const ReviewReminderStatusValues: readonly ReviewReminderStatus[] = Object.values(ReviewReminderStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewReminderStatusLabels: Record<ReviewReminderStatus, string> = {
  [ReviewReminderStatus.PENDING]: 'Pending',
  [ReviewReminderStatus.IN_APP_AVAILABLE]: 'In App Available',
  [ReviewReminderStatus.ACCEPTED_TEST]: 'Accepted Test',
  [ReviewReminderStatus.SUPPRESSED]: 'Suppressed',
  [ReviewReminderStatus.RETRY]: 'Retry',
  [ReviewReminderStatus.ATTENTION]: 'Attention',
  [ReviewReminderStatus.EXPIRED]: 'Expired',
};

export function isReviewReminderStatus(value: unknown): value is ReviewReminderStatus {
  return (ReviewReminderStatusValues as readonly unknown[]).includes(value);
}
