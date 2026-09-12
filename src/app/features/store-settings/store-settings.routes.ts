import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { STORE_SETTINGS_PERMISSIONS } from './store-settings.permissions';

/**
 * One route for a singleton. There is no `{id}` on the API and no list, so
 * `createCrudRoutes` does not apply.
 *
 * The route is gated on `settings.show` and the save control on
 * `settings.manage`, because the two are separate keys: a role may read the
 * store's configuration without being able to change it.
 */
export const storeSettingsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/store-settings/store-settings.component').then(
        (module) => module.StoreSettingsComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: STORE_SETTINGS_PERMISSIONS.show,
      title: 'storeSettings.title',
      breadcrumb: 'storeSettings.title',
    },
  },
];
