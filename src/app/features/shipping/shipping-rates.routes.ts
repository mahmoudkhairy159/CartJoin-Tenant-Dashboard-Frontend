import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { SHIPPING_RATE_PERMISSIONS } from './shipping.permissions';

/**
 * No detail page: `GET shipping/rates/{id}` returns exactly the fields the row
 * already shows plus the method's name, which the row also carries. A second
 * request would buy nothing, so `/shipping-rates/7` falls through to not-found.
 */
export const shippingRatesRoutes: Routes = createCrudRoutes({
  namespace: 'shippingRates',
  permissions: SHIPPING_RATE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/shipping-rate-list/shipping-rate-list.component').then(
        (module) => module.ShippingRateListComponent,
      ),
    form: () =>
      import('./pages/shipping-rate-form/shipping-rate-form.component').then(
        (module) => module.ShippingRateFormComponent,
      ),
  },
});
