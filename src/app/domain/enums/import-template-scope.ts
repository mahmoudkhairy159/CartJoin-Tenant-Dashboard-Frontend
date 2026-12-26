// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3f56d0cf. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/ImportTemplateScope.php  (backed by string)

export const ImportTemplateScope = {
  Admin: 'admin-api',
  Tenant: 'tenant-api',
} as const;

export type ImportTemplateScope = (typeof ImportTemplateScope)[keyof typeof ImportTemplateScope];

export const ImportTemplateScopeValues: readonly ImportTemplateScope[] = Object.values(ImportTemplateScope);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ImportTemplateScopeLabels: Record<ImportTemplateScope, string> = {
  [ImportTemplateScope.Admin]: 'Admin',
  [ImportTemplateScope.Tenant]: 'Tenant',
};

export function isImportTemplateScope(value: unknown): value is ImportTemplateScope {
  return (ImportTemplateScopeValues as readonly unknown[]).includes(value);
}
