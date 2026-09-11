import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { SHIPPING_METHOD_PERMISSIONS } from './shipping.permissions';

/** The detail page hosts the Rates tab, which the list row cannot. */
export const shippingMethodsRoutes: Routes = createCrudRoutes({
  namespace: 'shippingMethods',
  permissions: SHIPPING_METHOD_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/shipping-method-list/shipping-method-list.component').then(
        (module) => module.ShippingMethodListComponent,
      ),
    form: () =>
      import('./pages/shipping-method-form/shipping-method-form.component').then(
        (module) => module.ShippingMethodFormComponent,
      ),
    detail: () =>
      import('./pages/shipping-method-detail/shipping-method-detail.component').then(
        (module) => module.ShippingMethodDetailComponent,
      ),
  },
});
