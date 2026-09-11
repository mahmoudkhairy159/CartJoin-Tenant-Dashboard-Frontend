import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { BANNER_PERMISSIONS } from './banners.permissions';

export const bannersRoutes: Routes = createCrudRoutes({
  namespace: 'banners',
  permissions: BANNER_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/banner-list/banner-list.component').then(
        (module) => module.BannerListComponent,
      ),
    form: () =>
      import('./pages/banner-form/banner-form.component').then(
        (module) => module.BannerFormComponent,
      ),
    detail: () =>
      import('./pages/banner-detail/banner-detail.component').then(
        (module) => module.BannerDetailComponent,
      ),
  },
});
