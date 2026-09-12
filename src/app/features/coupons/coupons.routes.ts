import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { COUPON_PERMISSIONS } from './coupons.permissions';

/**
 * The detail page earns its place twice over: `show` eager-loads the product
 * and category restrictions, which the index does not carry, and it hosts the
 * redemptions tab behind its own permission.
 */
export const couponsRoutes: Routes = createCrudRoutes({
  namespace: 'coupons',
  permissions: COUPON_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/coupon-list/coupon-list.component').then(
        (module) => module.CouponListComponent,
      ),
    form: () =>
      import('./pages/coupon-form/coupon-form.component').then(
        (module) => module.CouponFormComponent,
      ),
    detail: () =>
      import('./pages/coupon-detail/coupon-detail.component').then(
        (module) => module.CouponDetailComponent,
      ),
  },
});
