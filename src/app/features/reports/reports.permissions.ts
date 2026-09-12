import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Reports/config/tenant_acl.php` — two keys.
 *
 * `reports.show` gates reading a report and `reports.export` gates queueing an
 * export. **Polling the export's status is gated on neither**: the controller
 * applies `auth:tenant-api` alone to `exportStatus`, and the service checks the
 * job belongs to the calling actor instead — someone else's job id is a 404.
 */
export const REPORT_PERMISSIONS = {
  show: 'reports.show',
  export: 'reports.export',
} as const satisfies Record<string, PermissionKey>;
