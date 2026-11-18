// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/TenantAdmin/App/Enums/TenantRolePermissionType.php  (backed by int)

export const TenantRolePermissionType = {
  ALL: 1,
  CUSTOM: 2,
} as const;

export type TenantRolePermissionType = (typeof TenantRolePermissionType)[keyof typeof TenantRolePermissionType];

export const TenantRolePermissionTypeValues: readonly TenantRolePermissionType[] = Object.values(TenantRolePermissionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantRolePermissionTypeLabels: Record<TenantRolePermissionType, string> = {
  [TenantRolePermissionType.ALL]: 'All',
  [TenantRolePermissionType.CUSTOM]: 'Custom',
};

export function isTenantRolePermissionType(value: unknown): value is TenantRolePermissionType {
  return (TenantRolePermissionTypeValues as readonly unknown[]).includes(value);
}
