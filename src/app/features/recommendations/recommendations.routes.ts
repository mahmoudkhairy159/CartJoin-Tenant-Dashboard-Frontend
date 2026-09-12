import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { RECOMMENDATION_PERMISSIONS } from './recommendations.permissions';

/**
 * One route, three tabs. The module has six endpoints between two permission
 * keys and no resource with an id of its own to navigate to — an exclusion is
 * identified by a composite key, and a pin cannot even be listed.
 */
export const recommendationsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/recommendations-page/recommendations-page.component').then(
        (module) => module.RecommendationsPageComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RECOMMENDATION_PERMISSIONS.show,
      title: 'recommendations.title',
      breadcrumb: 'recommendations.title',
    },
  },
];
