// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/TenantAdmin/App/Enums/TenantAdminExportJobType.php  (backed by int)

export const TenantAdminExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type TenantAdminExportJobType = (typeof TenantAdminExportJobType)[keyof typeof TenantAdminExportJobType];

export const TenantAdminExportJobTypeValues: readonly TenantAdminExportJobType[] = Object.values(TenantAdminExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantAdminExportJobTypeLabels: Record<TenantAdminExportJobType, string> = {
  [TenantAdminExportJobType.EXPORT]: 'Export',
  [TenantAdminExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isTenantAdminExportJobType(value: unknown): value is TenantAdminExportJobType {
  return (TenantAdminExportJobTypeValues as readonly unknown[]).includes(value);
}
