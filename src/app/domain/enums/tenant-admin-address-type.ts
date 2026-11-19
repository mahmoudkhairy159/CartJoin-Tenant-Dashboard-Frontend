// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/TenantAdmin/App/Enums/TenantAdminAddressType.php  (backed by int)

export const TenantAdminAddressType = {
  HOME: 1,
  WORK: 2,
  OFFICE: 3,
  OTHER: 4,
} as const;

export type TenantAdminAddressType = (typeof TenantAdminAddressType)[keyof typeof TenantAdminAddressType];

export const TenantAdminAddressTypeValues: readonly TenantAdminAddressType[] = Object.values(TenantAdminAddressType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantAdminAddressTypeLabels: Record<TenantAdminAddressType, string> = {
  [TenantAdminAddressType.HOME]: 'Home',
  [TenantAdminAddressType.WORK]: 'Work',
  [TenantAdminAddressType.OFFICE]: 'Office',
  [TenantAdminAddressType.OTHER]: 'Other',
};

export function isTenantAdminAddressType(value: unknown): value is TenantAdminAddressType {
  return (TenantAdminAddressTypeValues as readonly unknown[]).includes(value);
}
