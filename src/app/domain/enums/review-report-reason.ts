// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewReportReason.php  (backed by int)

export const ReviewReportReason = {
  Spam: 1,
  Abuse: 2,
  PersonalInformation: 3,
  Other: 4,
} as const;

export type ReviewReportReason = (typeof ReviewReportReason)[keyof typeof ReviewReportReason];

export const ReviewReportReasonValues: readonly ReviewReportReason[] = Object.values(ReviewReportReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewReportReasonLabels: Record<ReviewReportReason, string> = {
  [ReviewReportReason.Spam]: 'Spam',
  [ReviewReportReason.Abuse]: 'Abuse',
  [ReviewReportReason.PersonalInformation]: 'Personalinformation',
  [ReviewReportReason.Other]: 'Other',
};

export function isReviewReportReason(value: unknown): value is ReviewReportReason {
  return (ReviewReportReasonValues as readonly unknown[]).includes(value);
}
