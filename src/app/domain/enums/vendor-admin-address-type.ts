// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/VendorAdmin/App/Enums/VendorAdminAddressType.php  (backed by int)

export const VendorAdminAddressType = {
  HOME: 1,
  WORK: 2,
  OFFICE: 3,
  OTHER: 4,
} as const;

export type VendorAdminAddressType = (typeof VendorAdminAddressType)[keyof typeof VendorAdminAddressType];

export const VendorAdminAddressTypeValues: readonly VendorAdminAddressType[] = Object.values(VendorAdminAddressType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorAdminAddressTypeLabels: Record<VendorAdminAddressType, string> = {
  [VendorAdminAddressType.HOME]: 'Home',
  [VendorAdminAddressType.WORK]: 'Work',
  [VendorAdminAddressType.OFFICE]: 'Office',
  [VendorAdminAddressType.OTHER]: 'Other',
};

export function isVendorAdminAddressType(value: unknown): value is VendorAdminAddressType {
  return (VendorAdminAddressTypeValues as readonly unknown[]).includes(value);
}
