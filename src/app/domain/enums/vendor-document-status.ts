// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/VendorDocumentStatus.php  (backed by int)

export const VendorDocumentStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
} as const;

export type VendorDocumentStatus = (typeof VendorDocumentStatus)[keyof typeof VendorDocumentStatus];

export const VendorDocumentStatusValues: readonly VendorDocumentStatus[] = Object.values(VendorDocumentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorDocumentStatusLabels: Record<VendorDocumentStatus, string> = {
  [VendorDocumentStatus.PENDING]: 'Pending',
  [VendorDocumentStatus.APPROVED]: 'Approved',
  [VendorDocumentStatus.REJECTED]: 'Rejected',
};

export function isVendorDocumentStatus(value: unknown): value is VendorDocumentStatus {
  return (VendorDocumentStatusValues as readonly unknown[]).includes(value);
}
