import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Settings/config/tenant_acl.php` — three keys for three routes:
 * `show` reads, `manage` writes, `export` takes a snapshot.
 *
 * **`manage`, not `update`**: the key is spelled differently from every other
 * write on this surface, which is why it is imported rather than guessed.
 *
 * There is deliberately no import key. `POST /settings/import` exists on the
 * platform admin guard only, because an import would bypass the registry's
 * `tenant_writable` whitelist.
 */
export const STORE_SETTINGS_PERMISSIONS = {
  show: 'settings.show',
  manage: 'settings.manage',
  export: 'settings.export',
} as const satisfies Record<string, PermissionKey>;
