// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/TenantAdmin/App/Enums/TenantAdminExportJobStatus.php  (backed by int)

export const TenantAdminExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type TenantAdminExportJobStatus = (typeof TenantAdminExportJobStatus)[keyof typeof TenantAdminExportJobStatus];

export const TenantAdminExportJobStatusValues: readonly TenantAdminExportJobStatus[] = Object.values(TenantAdminExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantAdminExportJobStatusLabels: Record<TenantAdminExportJobStatus, string> = {
  [TenantAdminExportJobStatus.QUEUED]: 'Queued',
  [TenantAdminExportJobStatus.PROCESSING]: 'Processing',
  [TenantAdminExportJobStatus.COMPLETED]: 'Completed',
  [TenantAdminExportJobStatus.FAILED]: 'Failed',
  [TenantAdminExportJobStatus.EXPIRED]: 'Expired',
};

export function isTenantAdminExportJobStatus(value: unknown): value is TenantAdminExportJobStatus {
  return (TenantAdminExportJobStatusValues as readonly unknown[]).includes(value);
}
