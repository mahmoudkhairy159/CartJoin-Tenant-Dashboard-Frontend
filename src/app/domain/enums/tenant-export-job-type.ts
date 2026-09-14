// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantExportJobType.php  (backed by int)

export const TenantExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type TenantExportJobType = (typeof TenantExportJobType)[keyof typeof TenantExportJobType];

export const TenantExportJobTypeValues: readonly TenantExportJobType[] = Object.values(TenantExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantExportJobTypeLabels: Record<TenantExportJobType, string> = {
  [TenantExportJobType.EXPORT]: 'Export',
  [TenantExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isTenantExportJobType(value: unknown): value is TenantExportJobType {
  return (TenantExportJobTypeValues as readonly unknown[]).includes(value);
}
