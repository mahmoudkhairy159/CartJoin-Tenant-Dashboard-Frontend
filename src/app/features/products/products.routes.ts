import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PRODUCT_PERMISSIONS } from './products.permissions';

export const productsRoutes: Routes = createCrudRoutes({
  namespace: 'products',
  permissions: PRODUCT_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/product-list/product-list.component').then(
        (module) => module.ProductListComponent,
      ),
    form: () =>
      import('./pages/product-form/product-form.component').then(
        (module) => module.ProductFormComponent,
      ),
    detail: () =>
      import('./pages/product-detail/product-detail.component').then(
        (module) => module.ProductDetailComponent,
      ),
  },
});
