import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { FLASH_SALE_PERMISSIONS } from './flash-sales.permissions';

/**
 * The detail page hosts the products tab, which is a nested route rather than
 * a filterable list — nothing else can show it.
 */
export const flashSalesRoutes: Routes = createCrudRoutes({
  namespace: 'flashSales',
  permissions: FLASH_SALE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/flash-sale-list/flash-sale-list.component').then(
        (module) => module.FlashSaleListComponent,
      ),
    form: () =>
      import('./pages/flash-sale-form/flash-sale-form.component').then(
        (module) => module.FlashSaleFormComponent,
      ),
    detail: () =>
      import('./pages/flash-sale-detail/flash-sale-detail.component').then(
        (module) => module.FlashSaleDetailComponent,
      ),
  },
});
