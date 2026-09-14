// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/TenantBranchExportJobType.php  (backed by int)

export const TenantBranchExportJobType = {
  EXPORT: 1,
  IMPORT_PREVIEW: 2,
} as const;

export type TenantBranchExportJobType = (typeof TenantBranchExportJobType)[keyof typeof TenantBranchExportJobType];

export const TenantBranchExportJobTypeValues: readonly TenantBranchExportJobType[] = Object.values(TenantBranchExportJobType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantBranchExportJobTypeLabels: Record<TenantBranchExportJobType, string> = {
  [TenantBranchExportJobType.EXPORT]: 'Export',
  [TenantBranchExportJobType.IMPORT_PREVIEW]: 'Import Preview',
};

export function isTenantBranchExportJobType(value: unknown): value is TenantBranchExportJobType {
  return (TenantBranchExportJobTypeValues as readonly unknown[]).includes(value);
}
