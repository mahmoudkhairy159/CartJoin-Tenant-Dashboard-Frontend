import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { ORDER_PERMISSIONS } from './orders.permissions';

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
    path: 'drafts',
    loadComponent: () => import('./pages/order-drafts/order-drafts.component').then((module) => module.OrderDraftsComponent),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.manageDrafts,
      title: 'orders.drafts.title',
      breadcrumb: 'orders.drafts.title',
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
