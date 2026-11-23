// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/ApplicationStatus.php  (backed by int)

export const ApplicationStatus = {
  SUBMITTED: 1,
  UNDER_REVIEW: 2,
  APPROVED: 3,
  REJECTED: 4,
  PROVISIONED: 5,
  CLOSED: 6,
} as const;

export type ApplicationStatus = (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

export const ApplicationStatusValues: readonly ApplicationStatus[] = Object.values(ApplicationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ApplicationStatusLabels: Record<ApplicationStatus, string> = {
  [ApplicationStatus.SUBMITTED]: 'Submitted',
  [ApplicationStatus.UNDER_REVIEW]: 'Under Review',
  [ApplicationStatus.APPROVED]: 'Approved',
  [ApplicationStatus.REJECTED]: 'Rejected',
  [ApplicationStatus.PROVISIONED]: 'Provisioned',
  [ApplicationStatus.CLOSED]: 'Closed',
};

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return (ApplicationStatusValues as readonly unknown[]).includes(value);
}
