// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/UserExportJobType.php  (backed by int)

export const UserExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type UserExportJobType = (typeof UserExportJobType)[keyof typeof UserExportJobType];

export const UserExportJobTypeValues: readonly UserExportJobType[] = Object.values(UserExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const UserExportJobTypeLabels: Record<UserExportJobType, string> = {
  [UserExportJobType.EXPORT]: 'Export',
  [UserExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isUserExportJobType(value: unknown): value is UserExportJobType {
  return (UserExportJobTypeValues as readonly unknown[]).includes(value);
}
