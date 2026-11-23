// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewReminderChannel.php  (backed by int)

export const ReviewReminderChannel = {
  IN_APP: 1,
  SMS_TEST: 2,
} as const;

export type ReviewReminderChannel = (typeof ReviewReminderChannel)[keyof typeof ReviewReminderChannel];

export const ReviewReminderChannelValues: readonly ReviewReminderChannel[] = Object.values(ReviewReminderChannel);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewReminderChannelLabels: Record<ReviewReminderChannel, string> = {
  [ReviewReminderChannel.IN_APP]: 'In App',
  [ReviewReminderChannel.SMS_TEST]: 'Sms Test',
};

export function isReviewReminderChannel(value: unknown): value is ReviewReminderChannel {
  return (ReviewReminderChannelValues as readonly unknown[]).includes(value);
}
