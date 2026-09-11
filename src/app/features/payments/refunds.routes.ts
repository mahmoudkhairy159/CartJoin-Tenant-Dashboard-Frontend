import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REFUND_PERMISSIONS } from './payments.permissions';

/**
 * List and detail. There is no create route here: a refund is raised against an
 * order (`POST /orders/{id}/refunds`), so it starts from the order.
 */
export const refundsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/refund-list/refund-list.component').then(
        (module) => module.RefundListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.list.title',
      breadcrumb: 'refunds.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/refund-detail/refund-detail.component').then(
        (module) => module.RefundDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.detail.title',
      breadcrumb: 'refunds.detail.title',
    },
  },
];
