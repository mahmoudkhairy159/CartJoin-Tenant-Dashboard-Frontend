// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/ImportJobStatus.php  (backed by int)

export const ImportJobStatus = {
  QUEUED: 1,
  PREVIEWING: 2,
  PROCESSING: 3,
  COMPLETED: 4,
  FAILED: 5,
  CANCELLED: 6,
} as const;

export type ImportJobStatus = (typeof ImportJobStatus)[keyof typeof ImportJobStatus];

export const ImportJobStatusValues: readonly ImportJobStatus[] = Object.values(ImportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ImportJobStatusLabels: Record<ImportJobStatus, string> = {
  [ImportJobStatus.QUEUED]: 'Queued',
  [ImportJobStatus.PREVIEWING]: 'Previewing',
  [ImportJobStatus.PROCESSING]: 'Processing',
  [ImportJobStatus.COMPLETED]: 'Completed',
  [ImportJobStatus.FAILED]: 'Failed',
  [ImportJobStatus.CANCELLED]: 'Cancelled',
};

export function isImportJobStatus(value: unknown): value is ImportJobStatus {
  return (ImportJobStatusValues as readonly unknown[]).includes(value);
}
