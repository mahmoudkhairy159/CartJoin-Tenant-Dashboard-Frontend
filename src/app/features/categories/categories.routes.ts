import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { permissionGuard } from '@core/guards/permission.guard';
import { CATEGORY_PERMISSIONS } from './categories.permissions';

export const categoriesRoutes: Routes = [
  // The tree route must precede the crud routes: `:id` would otherwise match
  // the literal segment `tree`.
  {
    path: 'tree',
    canMatch: [permissionGuard],
    loadComponent: () =>
      import('./pages/category-tree/category-tree.component').then(
        (module) => module.CategoryTreeComponent,
      ),
    data: {
      permission: CATEGORY_PERMISSIONS.show,
      title: 'categories.tree.title',
      breadcrumb: 'categories.tree.breadcrumb',
    },
  },
  ...createCrudRoutes({
    namespace: 'categories',
    permissions: CATEGORY_PERMISSIONS,
    loaders: {
      list: () =>
        import('./pages/category-list/category-list.component').then(
          (module) => module.CategoryListComponent,
        ),
      form: () =>
        import('./pages/category-form/category-form.component').then(
          (module) => module.CategoryFormComponent,
        ),
      detail: () =>
        import('./pages/category-detail/category-detail.component').then(
          (module) => module.CategoryDetailComponent,
        ),
    },
  }),
];
