// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Admin/App/Enums/RolePermissionType.php  (backed by int)

export const RolePermissionType = {
  ALL: 1,
  CUSTOM: 2,
} as const;

export type RolePermissionType = (typeof RolePermissionType)[keyof typeof RolePermissionType];

export const RolePermissionTypeValues: readonly RolePermissionType[] = Object.values(RolePermissionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RolePermissionTypeLabels: Record<RolePermissionType, string> = {
  [RolePermissionType.ALL]: 'All',
  [RolePermissionType.CUSTOM]: 'Custom',
};

export function isRolePermissionType(value: unknown): value is RolePermissionType {
  return (RolePermissionTypeValues as readonly unknown[]).includes(value);
}
