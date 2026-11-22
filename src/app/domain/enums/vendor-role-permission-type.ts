// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/VendorAdmin/App/Enums/VendorRolePermissionType.php  (backed by int)

export const VendorRolePermissionType = {
  ALL: 1,
  CUSTOM: 2,
} as const;

export type VendorRolePermissionType = (typeof VendorRolePermissionType)[keyof typeof VendorRolePermissionType];

export const VendorRolePermissionTypeValues: readonly VendorRolePermissionType[] = Object.values(VendorRolePermissionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorRolePermissionTypeLabels: Record<VendorRolePermissionType, string> = {
  [VendorRolePermissionType.ALL]: 'All',
  [VendorRolePermissionType.CUSTOM]: 'Custom',
};

export function isVendorRolePermissionType(value: unknown): value is VendorRolePermissionType {
  return (VendorRolePermissionTypeValues as readonly unknown[]).includes(value);
}
