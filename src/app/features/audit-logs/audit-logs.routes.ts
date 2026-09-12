import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { AUDIT_LOG_PERMISSIONS } from './audit-logs.permissions';

/**
 * Two read-only routes. No `new` and no `:id/edit`: the log is written by the
 * backend and no guard exposes a write, so `createCrudRoutes` — which always
 * declares a create and an editor — would describe routes that do not exist.
 *
 * `:id` is not constrained to digits because the controller's signature is
 * `int|string`.
 */
export const auditLogsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/audit-log-list/audit-log-list.component').then(
        (module) => module.AuditLogListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: AUDIT_LOG_PERMISSIONS.show,
      title: 'auditLogs.list.title',
      breadcrumb: 'auditLogs.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/audit-log-detail/audit-log-detail.component').then(
        (module) => module.AuditLogDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: AUDIT_LOG_PERMISSIONS.show,
      title: 'auditLogs.detail.title',
      breadcrumb: 'auditLogs.detail.title',
    },
  },
];
