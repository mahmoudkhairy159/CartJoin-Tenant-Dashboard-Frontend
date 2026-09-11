import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { ORDER_PERMISSIONS } from './orders.permissions';

/**
 * List and detail only. An order is placed by a customer, so there is no create
 * and no edit form — what the store does to an order happens through the
 * lifecycle actions on the detail page.
 */
export const ordersRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/order-list/order-list.component').then((module) => module.OrderListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.list.title',
      breadcrumb: 'orders.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/order-detail/order-detail.component').then(
        (module) => module.OrderDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.detail.title',
      breadcrumb: 'orders.detail.title',
    },
  },
];
