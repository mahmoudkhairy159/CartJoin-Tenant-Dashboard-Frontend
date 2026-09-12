import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PROMOTION_PERMISSIONS } from './promotions.permissions';

/**
 * The detail page exists for the payloads: rules and rewards ride on the index
 * too, but a table row cannot show a JSON object, and activation belongs beside
 * the thing it acts on.
 */
export const promotionsRoutes: Routes = createCrudRoutes({
  namespace: 'promotions',
  permissions: PROMOTION_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/promotion-list/promotion-list.component').then(
        (module) => module.PromotionListComponent,
      ),
    form: () =>
      import('./pages/promotion-form/promotion-form.component').then(
        (module) => module.PromotionFormComponent,
      ),
    detail: () =>
      import('./pages/promotion-detail/promotion-detail.component').then(
        (module) => module.PromotionDetailComponent,
      ),
  },
});
