// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Settings/App/Enums/FeatureReleaseStatus.php  (backed by int)

export const FeatureReleaseStatus = {
  DRAFT: 1,
  PENDING_APPROVAL: 2,
  SCHEDULED: 3,
  ROLLING_OUT: 4,
  PAUSED: 5,
  COMPLETED: 6,
  ROLLED_BACK: 7,
} as const;

export type FeatureReleaseStatus = (typeof FeatureReleaseStatus)[keyof typeof FeatureReleaseStatus];

export const FeatureReleaseStatusValues: readonly FeatureReleaseStatus[] = Object.values(FeatureReleaseStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FeatureReleaseStatusLabels: Record<FeatureReleaseStatus, string> = {
  [FeatureReleaseStatus.DRAFT]: 'Draft',
  [FeatureReleaseStatus.PENDING_APPROVAL]: 'Pending Approval',
  [FeatureReleaseStatus.SCHEDULED]: 'Scheduled',
  [FeatureReleaseStatus.ROLLING_OUT]: 'Rolling Out',
  [FeatureReleaseStatus.PAUSED]: 'Paused',
  [FeatureReleaseStatus.COMPLETED]: 'Completed',
  [FeatureReleaseStatus.ROLLED_BACK]: 'Rolled Back',
};

export function isFeatureReleaseStatus(value: unknown): value is FeatureReleaseStatus {
  return (FeatureReleaseStatusValues as readonly unknown[]).includes(value);
}
