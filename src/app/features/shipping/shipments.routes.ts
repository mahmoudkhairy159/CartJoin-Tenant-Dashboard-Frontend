import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SHIPMENT_PERMISSIONS } from './shipping.permissions';

/**
 * Not `createCrudRoutes`: a shipment is raised by the order flow, so this guard
 * exposes no create and no destroy. There is a list and a record, and the
 * record is where status, tracking and timeline events are maintained — each
 * behind its own permission, checked inside the page rather than on a route.
 */
export const shipmentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/shipment-list/shipment-list.component').then(
        (module) => module.ShipmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPMENT_PERMISSIONS.show,
      title: 'shipments.list.title',
      breadcrumb: 'shipments.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/shipment-detail/shipment-detail.component').then(
        (module) => module.ShipmentDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPMENT_PERMISSIONS.show,
      title: 'shipments.detail.title',
      breadcrumb: 'shipments.detail.title',
    },
  },
];
