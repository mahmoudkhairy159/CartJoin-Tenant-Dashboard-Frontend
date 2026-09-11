import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PAYMENT_GATEWAY_PERMISSIONS } from './payments.permissions';

/**
 * No detail page: a gateway's only interesting field beyond the row is its
 * config, and that is write-only — `show` adds nothing a reader could use.
 */
export const paymentGatewaysRoutes: Routes = createCrudRoutes({
  namespace: 'paymentGateways',
  permissions: PAYMENT_GATEWAY_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/payment-gateway-list/payment-gateway-list.component').then(
        (module) => module.PaymentGatewayListComponent,
      ),
    form: () =>
      import('./pages/payment-gateway-form/payment-gateway-form.component').then(
        (module) => module.PaymentGatewayFormComponent,
      ),
  },
});
