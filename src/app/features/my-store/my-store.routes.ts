import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { MY_STORE_PERMISSIONS } from './my-store.permissions';

/**
 * A singleton, so `createCrudRoutes` does not apply: there is no list, no `new`,
 * and no `:id`. The three screens are the profile and its two replace-all
 * editors, each gated on its own key because the backend gates them separately.
 */
export const myStoreRoutes: Routes = [
  {
    path: '',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/my-store-profile/my-store-profile.component').then(
        (module) => module.MyStoreProfileComponent,
      ),
    data: {
      permission: MY_STORE_PERMISSIONS.show,
      title: 'myStore.title',
      breadcrumb: 'myStore.title',
    },
  },
  {
    path: 'working-hours',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/my-store-working-hours/my-store-working-hours.component').then(
        (module) => module.MyStoreWorkingHoursComponent,
      ),
    data: {
      permission: MY_STORE_PERMISSIONS.updateWorkingHours,
      title: 'myStore.workingHours.title',
      breadcrumb: 'myStore.workingHours.title',
    },
  },
  {
    path: 'owners',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/my-store-owners/my-store-owners.component').then(
        (module) => module.MyStoreOwnersComponent,
      ),
    data: {
      permission: MY_STORE_PERMISSIONS.updateOwners,
      title: 'myStore.owners.title',
      breadcrumb: 'myStore.owners.title',
    },
  },
];
