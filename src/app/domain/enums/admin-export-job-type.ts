// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Admin/App/Enums/AdminExportJobType.php  (backed by int)

export const AdminExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type AdminExportJobType = (typeof AdminExportJobType)[keyof typeof AdminExportJobType];

export const AdminExportJobTypeValues: readonly AdminExportJobType[] = Object.values(AdminExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const AdminExportJobTypeLabels: Record<AdminExportJobType, string> = {
  [AdminExportJobType.EXPORT]: 'Export',
  [AdminExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isAdminExportJobType(value: unknown): value is AdminExportJobType {
  return (AdminExportJobTypeValues as readonly unknown[]).includes(value);
}
