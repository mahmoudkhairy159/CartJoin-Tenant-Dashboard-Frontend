import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { PAYMENT_PERMISSIONS } from './payments.permissions';

/**
 * Payments only. **No detail route**: `show` returns nothing the list row does
 * not already carry, so a second request would show the same fields.
 *
 * Gateways and refunds have their own route trees — they carry different keys
 * and belong in different places in the navigation.
 */
export const paymentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payment-list/payment-list.component').then(
        (module) => module.PaymentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYMENT_PERMISSIONS.show,
      title: 'payments.list.title',
      breadcrumb: 'payments.title',
    },
  },
];
