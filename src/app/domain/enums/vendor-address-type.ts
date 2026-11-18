// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/VendorAddressType.php  (backed by int)

export const VendorAddressType = {
  LEGAL: 1,
  WAREHOUSE: 2,
  OFFICE: 3,
  RETURNS: 4,
} as const;

export type VendorAddressType = (typeof VendorAddressType)[keyof typeof VendorAddressType];

export const VendorAddressTypeValues: readonly VendorAddressType[] = Object.values(VendorAddressType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorAddressTypeLabels: Record<VendorAddressType, string> = {
  [VendorAddressType.LEGAL]: 'Legal',
  [VendorAddressType.WAREHOUSE]: 'Warehouse',
  [VendorAddressType.OFFICE]: 'Office',
  [VendorAddressType.RETURNS]: 'Returns',
};

export function isVendorAddressType(value: unknown): value is VendorAddressType {
  return (VendorAddressTypeValues as readonly unknown[]).includes(value);
}
