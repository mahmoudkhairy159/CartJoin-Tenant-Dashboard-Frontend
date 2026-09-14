// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantBranchExportJobStatus.php  (backed by int)

export const TenantBranchExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type TenantBranchExportJobStatus = (typeof TenantBranchExportJobStatus)[keyof typeof TenantBranchExportJobStatus];

export const TenantBranchExportJobStatusValues: readonly TenantBranchExportJobStatus[] = Object.values(TenantBranchExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantBranchExportJobStatusLabels: Record<TenantBranchExportJobStatus, string> = {
  [TenantBranchExportJobStatus.QUEUED]: 'Queued',
  [TenantBranchExportJobStatus.PROCESSING]: 'Processing',
  [TenantBranchExportJobStatus.COMPLETED]: 'Completed',
  [TenantBranchExportJobStatus.FAILED]: 'Failed',
  [TenantBranchExportJobStatus.EXPIRED]: 'Expired',
};

export function isTenantBranchExportJobStatus(value: unknown): value is TenantBranchExportJobStatus {
  return (TenantBranchExportJobStatusValues as readonly unknown[]).includes(value);
}
