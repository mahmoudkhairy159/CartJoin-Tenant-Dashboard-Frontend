import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { RETURN_PERMISSIONS } from './returns.permissions';

/**
 * List and detail. There is no create — a customer raises a return — and no
 * edit form: `PUT /returns/{id}` takes notes and nothing else, so that field
 * lives alongside the handling steps on the detail page rather than on a form
 * of its own.
 */
export const returnsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/return-list/return-list.component').then(
        (module) => module.ReturnListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.list.title',
      breadcrumb: 'returns.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/return-detail/return-detail.component').then(
        (module) => module.ReturnDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.detail.title',
      breadcrumb: 'returns.detail.title',
    },
  },
];
