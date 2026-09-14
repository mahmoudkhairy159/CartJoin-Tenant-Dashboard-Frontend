// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/VendorExportJobStatus.php  (backed by int)

export const VendorExportJobStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type VendorExportJobStatus = (typeof VendorExportJobStatus)[keyof typeof VendorExportJobStatus];

export const VendorExportJobStatusValues: readonly VendorExportJobStatus[] = Object.values(VendorExportJobStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorExportJobStatusLabels: Record<VendorExportJobStatus, string> = {
  [VendorExportJobStatus.QUEUED]: 'Queued',
  [VendorExportJobStatus.PROCESSING]: 'Processing',
  [VendorExportJobStatus.COMPLETED]: 'Completed',
  [VendorExportJobStatus.FAILED]: 'Failed',
  [VendorExportJobStatus.EXPIRED]: 'Expired',
};

export function isVendorExportJobStatus(value: unknown): value is VendorExportJobStatus {
  return (VendorExportJobStatusValues as readonly unknown[]).includes(value);
}
