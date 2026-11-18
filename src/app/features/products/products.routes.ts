import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PRODUCT_PERMISSIONS } from './products.permissions';

export const productsRoutes: Routes = [
  ...['import', 'imports/:id'].map((path) => ({
    path,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PRODUCT_PERMISSIONS.import,
      title: 'productImport.title',
      breadcrumb: 'productImport.title',
    },
    loadComponent: () =>
      import('./pages/product-import/product-import.component').then(
        (module) => module.ProductImportComponent,
      ),
  })),
  ...createCrudRoutes({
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
  }).map((route) =>
    route.path === ':id' ? { ...route, canDeactivate: [unsavedChangesGuard] } : route,
  ),
];
