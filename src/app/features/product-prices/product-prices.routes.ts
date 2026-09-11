import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PRODUCT_PRICE_PERMISSIONS } from './product-prices.permissions';

/**
 * List, create and edit. **No detail route** — `ProductPriceResource` shows
 * nothing on `show` that the list row does not already carry, so a detail page
 * would be a second request to see the same six fields.
 */
export const productPricesRoutes: Routes = createCrudRoutes({
  namespace: 'productPrices',
  permissions: PRODUCT_PRICE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/product-price-list/product-price-list.component').then(
        (module) => module.ProductPriceListComponent,
      ),
    form: () =>
      import('./pages/product-price-form/product-price-form.component').then(
        (module) => module.ProductPriceFormComponent,
      ),
  },
});
