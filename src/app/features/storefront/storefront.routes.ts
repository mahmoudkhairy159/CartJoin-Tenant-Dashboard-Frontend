import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { STOREFRONT_PERMISSIONS } from './storefront.permissions';

/**
 * Settings and design share the storefront settings permission. Home layout
 * uses its own permission so it can be delegated independently.
 */
export const storefrontRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'settings',
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./pages/storefront-settings/storefront-settings.component').then(
        (module) => module.StorefrontSettingsComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: STOREFRONT_PERMISSIONS.settings,
      title: 'storefront.settings.title',
      breadcrumb: 'storefront.settings.title',
    },
  },
  {
    path: 'design',
    loadComponent: () =>
      import('./pages/storefront-design/storefront-design.component').then(
        (module) => module.StorefrontDesignComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: STOREFRONT_PERMISSIONS.settings,
      title: 'storefront.design.title',
      breadcrumb: 'storefront.design.title',
    },
  },
  {
    path: 'home',
    loadComponent: () =>
      import('./pages/storefront-home/storefront-home.component').then(
        (module) => module.StorefrontHomeComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: STOREFRONT_PERMISSIONS.home,
      title: 'storefront.home.title',
      breadcrumb: 'storefront.home.title',
    },
  },
];
