// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/StatementExportStatus.php  (backed by int)

export const StatementExportStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  READY: 3,
  FAILED: 4,
} as const;

export type StatementExportStatus = (typeof StatementExportStatus)[keyof typeof StatementExportStatus];

export const StatementExportStatusValues: readonly StatementExportStatus[] = Object.values(StatementExportStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const StatementExportStatusLabels: Record<StatementExportStatus, string> = {
  [StatementExportStatus.QUEUED]: 'Queued',
  [StatementExportStatus.PROCESSING]: 'Processing',
  [StatementExportStatus.READY]: 'Ready',
  [StatementExportStatus.FAILED]: 'Failed',
};

export function isStatementExportStatus(value: unknown): value is StatementExportStatus {
  return (StatementExportStatusValues as readonly unknown[]).includes(value);
}
