// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/VendorExportJobType.php  (backed by int)

export const VendorExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type VendorExportJobType = (typeof VendorExportJobType)[keyof typeof VendorExportJobType];

export const VendorExportJobTypeValues: readonly VendorExportJobType[] = Object.values(VendorExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorExportJobTypeLabels: Record<VendorExportJobType, string> = {
  [VendorExportJobType.EXPORT]: 'Export',
  [VendorExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isVendorExportJobType(value: unknown): value is VendorExportJobType {
  return (VendorExportJobTypeValues as readonly unknown[]).includes(value);
}
