import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Search/config/tenant_acl.php` — one key for one route.
 *
 * The module's other tenant capabilities (the search itself, suggestions) are
 * customer-facing and live on another guard; this surface only reads the log.
 */
export const SEARCH_QUERY_LOG_PERMISSIONS = {
  show: 'search-query-log.show',
} as const satisfies Record<string, PermissionKey>;
