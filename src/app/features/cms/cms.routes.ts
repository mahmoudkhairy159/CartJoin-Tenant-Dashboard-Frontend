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
 * All three declare a detail route. `GET /{id}` is not merely what the editor
 * reads: it is the only route that returns a page's or block's body in a form
 * a reader can see (the list carries a tag-stripped 120-character excerpt),
 * and the only one that resolves a menu item's link target. The editors stay
 * at `:id/edit`, guarded by `update`; `:id` is guarded by `show`, so a
 * read-only role has a record page to land on.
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
    detail: () =>
      import('./pages/cms-page-detail/cms-page-detail.component').then(
        (module) => module.CmsPageDetailComponent,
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
    detail: () =>
      import('./pages/content-block-detail/content-block-detail.component').then(
        (module) => module.ContentBlockDetailComponent,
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
    detail: () =>
      import('./pages/navigation-menu-detail/navigation-menu-detail.component').then(
        (module) => module.NavigationMenuDetailComponent,
      ),
  },
});
