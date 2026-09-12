import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/AuditLog/config/tenant_acl.php` — two keys: `show` guards the list
 * and one record, `export` is its own.
 *
 * There is no create, update or destroy on any guard: the log is written by
 * the backend and is immutable from the API.
 */
export const AUDIT_LOG_PERMISSIONS = {
  show: 'audit-logs.show',
  export: 'audit-logs.export',
} as const satisfies Record<string, PermissionKey>;
