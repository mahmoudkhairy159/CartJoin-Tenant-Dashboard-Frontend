import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { createCrudRoutes } from '@shared/utils/crud-routes';
import { COUPON_PERMISSIONS } from './coupons.permissions';

/**
 * The detail page earns its place twice over: `show` eager-loads the product
 * and category restrictions, which the index does not carry, and it hosts the
 * redemptions tab behind its own permission.
 */
export const couponsRoutes: Routes = [
  {
    path: 'batches/new',
    loadComponent: () => import('./pages/coupon-form/coupon-form.component').then((m) => m.CouponFormComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: COUPON_PERMISSIONS.create,
      title: 'coupons.batches.create',
      breadcrumb: 'coupons.batches.create',
      batch: true,
    },
  },
  {
    path: 'batches',
    loadComponent: () => import('./pages/coupon-batches/coupon-batches.component').then((m) => m.CouponBatchesComponent),
    canMatch: [permissionGuard],
    data: {
      permission: COUPON_PERMISSIONS.show,
      title: 'coupons.batches.title',
      breadcrumb: 'coupons.batches.title',
    },
  },
  ...createCrudRoutes({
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
  }),
];
