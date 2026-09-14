// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantExportJobStatus.php  (backed by int)

export const TenantExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type TenantExportJobStatus = (typeof TenantExportJobStatus)[keyof typeof TenantExportJobStatus];

export const TenantExportJobStatusValues: readonly TenantExportJobStatus[] = Object.values(TenantExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantExportJobStatusLabels: Record<TenantExportJobStatus, string> = {
  [TenantExportJobStatus.QUEUED]: 'Queued',
  [TenantExportJobStatus.PROCESSING]: 'Processing',
  [TenantExportJobStatus.COMPLETED]: 'Completed',
  [TenantExportJobStatus.FAILED]: 'Failed',
  [TenantExportJobStatus.EXPIRED]: 'Expired',
};

export function isTenantExportJobStatus(value: unknown): value is TenantExportJobStatus {
  return (TenantExportJobStatusValues as readonly unknown[]).includes(value);
}
