import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PRICE_LIST_PERMISSIONS } from './price-lists.permissions';

/**
 * The detail page is where a list's items are read and edited, so it is not
 * optional here the way it is for product prices.
 */
export const priceListsRoutes: Routes = createCrudRoutes({
  namespace: 'priceLists',
  permissions: PRICE_LIST_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/price-list-list/price-list-list.component').then(
        (module) => module.PriceListListComponent,
      ),
    form: () =>
      import('./pages/price-list-form/price-list-form.component').then(
        (module) => module.PriceListFormComponent,
      ),
    detail: () =>
      import('./pages/price-list-detail/price-list-detail.component').then(
        (module) => module.PriceListDetailComponent,
      ),
  },
});
