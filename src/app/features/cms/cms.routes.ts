import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from './cms.permissions';

/**
 * Three CRUD resources, all under the `/cms` path segment the backend uses.
 *
 * None declares a detail route: each `show` response is exactly what its edit
 * form reads — the translations bundle, and for a menu its resolved items — so
 * a read-only page would be a second request for the same fields. The editors
 * are at `:id/edit`, and `/cms/pages/7` is simply not declared.
 */
export const cmsPagesRoutes: Routes = createCrudRoutes({
  namespace: 'cmsPages',
  permissions: CMS_PAGE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/cms-page-list/cms-page-list.component').then(
        (module) => module.CmsPageListComponent,
      ),
    form: () =>
      import('./pages/cms-page-form/cms-page-form.component').then(
        (module) => module.CmsPageFormComponent,
      ),
  },
});

export const contentBlocksRoutes: Routes = createCrudRoutes({
  namespace: 'contentBlocks',
  permissions: CONTENT_BLOCK_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/content-block-list/content-block-list.component').then(
        (module) => module.ContentBlockListComponent,
      ),
    form: () =>
      import('./pages/content-block-form/content-block-form.component').then(
        (module) => module.ContentBlockFormComponent,
      ),
  },
});

export const navigationMenusRoutes: Routes = createCrudRoutes({
  namespace: 'navigationMenus',
  permissions: NAVIGATION_MENU_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/navigation-menu-list/navigation-menu-list.component').then(
        (module) => module.NavigationMenuListComponent,
      ),
    form: () =>
      import('./pages/navigation-menu-form/navigation-menu-form.component').then(
        (module) => module.NavigationMenuFormComponent,
      ),
  },
});
