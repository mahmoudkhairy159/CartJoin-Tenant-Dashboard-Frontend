import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Import templates are read-only: one generated key covers both the list and the
 * download, matching `ImportTemplateController`'s single
 * `permission:import-templates.show` middleware on `index` and `download`.
 */
export const IMPORT_TEMPLATE_PERMISSIONS = {
  show: 'import-templates.show' as PermissionKey,
} as const;
