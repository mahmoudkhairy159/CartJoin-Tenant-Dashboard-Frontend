// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/UserExportJobStatus.php  (backed by int)

export const UserExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type UserExportJobStatus = (typeof UserExportJobStatus)[keyof typeof UserExportJobStatus];

export const UserExportJobStatusValues: readonly UserExportJobStatus[] = Object.values(UserExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const UserExportJobStatusLabels: Record<UserExportJobStatus, string> = {
  [UserExportJobStatus.QUEUED]: 'Queued',
  [UserExportJobStatus.PROCESSING]: 'Processing',
  [UserExportJobStatus.COMPLETED]: 'Completed',
  [UserExportJobStatus.FAILED]: 'Failed',
  [UserExportJobStatus.EXPIRED]: 'Expired',
};

export function isUserExportJobStatus(value: unknown): value is UserExportJobStatus {
  return (UserExportJobStatusValues as readonly unknown[]).includes(value);
}
