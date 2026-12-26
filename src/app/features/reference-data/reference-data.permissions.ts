import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Reference data spans four modules, and each piece has its own key:
 *
 * - `Modules/Core/config/tenant_acl.php` — `configs.show`, `colors.show`,
 *   `tags.show`, `import-templates.show` (plus `uploads.generate`, which
 *   belongs to the presigned-upload flow rather than to any screen here).
 * - `Modules/Currency/config/tenant_acl.php` — `currencies.show` grants read access.
 * - `Modules/Area` — geography is readable by any signed-in tenant admin: the
 *   three `*.show` keys exist in the ACL but `GeoReadController` enforces none
 *   of them, so nothing here gates the geography tab.
 *
 * The screen gates **each tab** on its own key rather than the page on one of
 * them, because a role may legitimately hold some and not others.
 */
export const REFERENCE_DATA_PERMISSIONS = {
  configs: 'configs.show',
  colors: 'colors.show',
  tags: 'tags.show',
  templates: 'import-templates.show',
} as const satisfies Record<string, PermissionKey>;

/**
 * What the route itself requires: **any** of the four. A role with only
 * `tags.show` still has a screen worth opening, and `permissionGuard` resolves
 * an array with `hasAny`.
 */
export const REFERENCE_DATA_ROUTE_PERMISSIONS: readonly PermissionKey[] = [
  REFERENCE_DATA_PERMISSIONS.configs,
  REFERENCE_DATA_PERMISSIONS.colors,
  REFERENCE_DATA_PERMISSIONS.tags,
  REFERENCE_DATA_PERMISSIONS.templates,
];
