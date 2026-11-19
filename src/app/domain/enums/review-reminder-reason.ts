// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewReminderReason.php  (backed by int)

export const ReviewReminderReason = {
  DISABLED: 1,
  STORE_INACTIVE: 2,
  ORDER_NOT_DELIVERED: 3,
  TEST_SOURCE: 4,
  RECIPIENT_CHANGED: 5,
  ACCOUNT_INELIGIBLE: 6,
  RELATIONSHIP_INELIGIBLE: 7,
  ALREADY_REVIEWED: 8,
  FEATURE_DISABLED: 9,
  CONSENT_MISSING: 10,
  NOTICE_CHANGED: 11,
  CONTACT_UNVERIFIED: 12,
  CONTACT_CHANGED: 13,
  TRANSPORT_UNAVAILABLE: 14,
  ATTEMPT_FAILED: 15,
  DEADLINE: 16,
} as const;

export type ReviewReminderReason = (typeof ReviewReminderReason)[keyof typeof ReviewReminderReason];

export const ReviewReminderReasonValues: readonly ReviewReminderReason[] = Object.values(ReviewReminderReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewReminderReasonLabels: Record<ReviewReminderReason, string> = {
  [ReviewReminderReason.DISABLED]: 'Disabled',
  [ReviewReminderReason.STORE_INACTIVE]: 'Store Inactive',
  [ReviewReminderReason.ORDER_NOT_DELIVERED]: 'Order Not Delivered',
  [ReviewReminderReason.TEST_SOURCE]: 'Test Source',
  [ReviewReminderReason.RECIPIENT_CHANGED]: 'Recipient Changed',
  [ReviewReminderReason.ACCOUNT_INELIGIBLE]: 'Account Ineligible',
  [ReviewReminderReason.RELATIONSHIP_INELIGIBLE]: 'Relationship Ineligible',
  [ReviewReminderReason.ALREADY_REVIEWED]: 'Already Reviewed',
  [ReviewReminderReason.FEATURE_DISABLED]: 'Feature Disabled',
  [ReviewReminderReason.CONSENT_MISSING]: 'Consent Missing',
  [ReviewReminderReason.NOTICE_CHANGED]: 'Notice Changed',
  [ReviewReminderReason.CONTACT_UNVERIFIED]: 'Contact Unverified',
  [ReviewReminderReason.CONTACT_CHANGED]: 'Contact Changed',
  [ReviewReminderReason.TRANSPORT_UNAVAILABLE]: 'Transport Unavailable',
  [ReviewReminderReason.ATTEMPT_FAILED]: 'Attempt Failed',
  [ReviewReminderReason.DEADLINE]: 'Deadline',
};

export function isReviewReminderReason(value: unknown): value is ReviewReminderReason {
  return (ReviewReminderReasonValues as readonly unknown[]).includes(value);
}
