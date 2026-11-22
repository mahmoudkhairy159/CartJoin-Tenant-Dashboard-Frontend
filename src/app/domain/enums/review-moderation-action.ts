// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Review/App/Enums/ReviewModerationAction.php  (backed by int)

export const ReviewModerationAction = {
  Approve: 1,
  Reject: 2,
  PlatformHide: 3,
  PlatformRestore: 4,
  AuthorEdit: 5,
  AuthorUpload: 6,
  AuthorDelete: 7,
  AuthorRemoveImage: 8,
} as const;

export type ReviewModerationAction = (typeof ReviewModerationAction)[keyof typeof ReviewModerationAction];

export const ReviewModerationActionValues: readonly ReviewModerationAction[] = Object.values(ReviewModerationAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReviewModerationActionLabels: Record<ReviewModerationAction, string> = {
  [ReviewModerationAction.Approve]: 'Approve',
  [ReviewModerationAction.Reject]: 'Reject',
  [ReviewModerationAction.PlatformHide]: 'Platformhide',
  [ReviewModerationAction.PlatformRestore]: 'Platformrestore',
  [ReviewModerationAction.AuthorEdit]: 'Authoredit',
  [ReviewModerationAction.AuthorUpload]: 'Authorupload',
  [ReviewModerationAction.AuthorDelete]: 'Authordelete',
  [ReviewModerationAction.AuthorRemoveImage]: 'Authorremoveimage',
};

export function isReviewModerationAction(value: unknown): value is ReviewModerationAction {
  return (ReviewModerationActionValues as readonly unknown[]).includes(value);
}
