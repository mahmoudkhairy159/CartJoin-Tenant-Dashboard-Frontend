// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Admin/App/Enums/AdminExportJobStatus.php  (backed by int)

export const AdminExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type AdminExportJobStatus = (typeof AdminExportJobStatus)[keyof typeof AdminExportJobStatus];

export const AdminExportJobStatusValues: readonly AdminExportJobStatus[] = Object.values(AdminExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const AdminExportJobStatusLabels: Record<AdminExportJobStatus, string> = {
  [AdminExportJobStatus.QUEUED]: 'Queued',
  [AdminExportJobStatus.PROCESSING]: 'Processing',
  [AdminExportJobStatus.COMPLETED]: 'Completed',
  [AdminExportJobStatus.FAILED]: 'Failed',
  [AdminExportJobStatus.EXPIRED]: 'Expired',
};

export function isAdminExportJobStatus(value: unknown): value is AdminExportJobStatus {
  return (AdminExportJobStatusValues as readonly unknown[]).includes(value);
}
