// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/VendorDocumentType.php  (backed by int)

export const VendorDocumentType = {
  TRADE_LICENSE: 1,
  TAX_CERTIFICATE: 2,
  BANK_STATEMENT: 3,
  IDENTITY_DOCUMENT: 4,
  OTHER: 5,
} as const;

export type VendorDocumentType = (typeof VendorDocumentType)[keyof typeof VendorDocumentType];

export const VendorDocumentTypeValues: readonly VendorDocumentType[] = Object.values(VendorDocumentType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorDocumentTypeLabels: Record<VendorDocumentType, string> = {
  [VendorDocumentType.TRADE_LICENSE]: 'Trade License',
  [VendorDocumentType.TAX_CERTIFICATE]: 'Tax Certificate',
  [VendorDocumentType.BANK_STATEMENT]: 'Bank Statement',
  [VendorDocumentType.IDENTITY_DOCUMENT]: 'Identity Document',
  [VendorDocumentType.OTHER]: 'Other',
};

export function isVendorDocumentType(value: unknown): value is VendorDocumentType {
  return (VendorDocumentTypeValues as readonly unknown[]).includes(value);
}
