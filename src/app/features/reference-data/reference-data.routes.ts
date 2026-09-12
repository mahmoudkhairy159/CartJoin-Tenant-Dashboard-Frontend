import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REFERENCE_DATA_ROUTE_PERMISSIONS } from './reference-data.permissions';

/**
 * One screen. The route requires **any** of the four Core keys — a role with
 * only `tags.show` still has something to read — and each tab gates itself on
 * its own key from there.
 *
 * The geography tab is reachable even with none of them, which is correct:
 * `GeoReadController` enforces no permission at all. That is also why the
 * route's guard is not the whole story and the tabs carry their own.
 */
export const referenceDataRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/reference-data/reference-data.component').then(
        (module) => module.ReferenceDataComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFERENCE_DATA_ROUTE_PERMISSIONS,
      title: 'referenceData.title',
      breadcrumb: 'referenceData.title',
    },
  },
];
