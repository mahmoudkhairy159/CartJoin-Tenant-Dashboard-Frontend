// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/ExportJobStatus.php  (backed by int)

export const ExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type ExportJobStatus = (typeof ExportJobStatus)[keyof typeof ExportJobStatus];

export const ExportJobStatusValues: readonly ExportJobStatus[] = Object.values(ExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ExportJobStatusLabels: Record<ExportJobStatus, string> = {
  [ExportJobStatus.QUEUED]: 'Queued',
  [ExportJobStatus.PROCESSING]: 'Processing',
  [ExportJobStatus.COMPLETED]: 'Completed',
  [ExportJobStatus.FAILED]: 'Failed',
  [ExportJobStatus.EXPIRED]: 'Expired',
};

export function isExportJobStatus(value: unknown): value is ExportJobStatus {
  return (ExportJobStatusValues as readonly unknown[]).includes(value);
}
