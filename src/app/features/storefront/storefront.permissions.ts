import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Storefront/config/tenant_acl.php` — the module whose ACL file uses
 * the **third shape** the generator handles: the key *is* the array key, with
 * no `'key' =>` entry. Two keys, each applied to a whole controller.
 *
 * The split is by surface, not by verb: settings and the home layout are
 * separate grants, and each covers reading as well as writing — so a role that
 * can arrange the home page cannot necessarily change maintenance mode.
 */
export const STOREFRONT_PERMISSIONS = {
  /** Read and write the storefront settings singleton. */
  settings: 'storefront.settings.manage',
  /** Read and write the home-page layout. */
  home: 'storefront.home.manage',
} as const satisfies Record<string, PermissionKey>;
