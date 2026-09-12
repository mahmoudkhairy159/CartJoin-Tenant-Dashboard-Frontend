import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { STOREFRONT_PERMISSIONS } from './storefront.permissions';

/**
 * Two singletons behind two independent keys — a role that arranges the home
 * page need not be able to change maintenance mode, so there is no parent
 * grant.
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
