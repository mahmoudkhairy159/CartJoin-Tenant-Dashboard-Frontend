import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { BRAND_PERMISSIONS } from './brands.permissions';

export const brandsRoutes: Routes = createCrudRoutes({
  namespace: 'brands',
  permissions: BRAND_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/brand-list/brand-list.component').then((module) => module.BrandListComponent),
    form: () =>
      import('./pages/brand-form/brand-form.component').then((module) => module.BrandFormComponent),
    detail: () =>
      import('./pages/brand-detail/brand-detail.component').then(
        (module) => module.BrandDetailComponent,
      ),
  },
});
