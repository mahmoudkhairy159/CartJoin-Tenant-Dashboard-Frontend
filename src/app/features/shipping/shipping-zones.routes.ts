import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { SHIPPING_ZONE_PERMISSIONS } from './shipping.permissions';

/**
 * A zone's detail page earns its place: `show` eager-loads `regions.regionable`
 * and it hosts the Methods tab, neither of which the row can carry.
 */
export const shippingZonesRoutes: Routes = createCrudRoutes({
  namespace: 'shippingZones',
  permissions: SHIPPING_ZONE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/shipping-zone-list/shipping-zone-list.component').then(
        (module) => module.ShippingZoneListComponent,
      ),
    form: () =>
      import('./pages/shipping-zone-form/shipping-zone-form.component').then(
        (module) => module.ShippingZoneFormComponent,
      ),
    detail: () =>
      import('./pages/shipping-zone-detail/shipping-zone-detail.component').then(
        (module) => module.ShippingZoneDetailComponent,
      ),
  },
});
