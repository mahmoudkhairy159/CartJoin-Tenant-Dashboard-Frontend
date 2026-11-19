import { Routes } from '@angular/router';

import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { createCrudRoutes } from '@shared/utils/crud-routes';
import { PRICE_LIST_PERMISSIONS } from './price-lists.permissions';

/**
 * The detail page is where a list's items are read and edited, so it is not
 * optional here the way it is for product prices.
 */
const legacyRoutes = createCrudRoutes({
  namespace: 'priceLists',
  permissions: PRICE_LIST_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/price-list-list/price-list-list.component').then(
        (module) => module.PriceListListComponent,
      ),
    form: () =>
      import('./pages/price-list-form/price-list-form.component').then(
        (module) => module.PriceListFormComponent,
      ),
    detail: () =>
      import('./pages/price-list-detail/price-list-detail.component').then(
        (module) => module.PriceListDetailComponent,
      ),
  },
}).map((route) =>
  route.path === ':id' ? { ...route, canDeactivate: [unsavedChangesGuard] } : route,
);

export const priceListsRoutes: Routes = [
  {
    path: 'contracts',
    loadComponent: () => import('./pages/pricing-contracts/pricing-contracts.component')
      .then((module) => module.PricingContractsComponent),
    canMatch: [permissionGuard],
    data: {
      permission: PRICE_LIST_PERMISSIONS.show,
      title: 'pricingContracts.title',
      breadcrumb: 'pricingContracts.title',
    },
  },
  {
    path: ':id/versions',
    loadComponent: () => import('./pages/price-list-versions/price-list-versions.component')
      .then((module) => module.PriceListVersionsComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PRICE_LIST_PERMISSIONS.show,
      title: 'priceLists.versions.title',
      breadcrumb: 'priceLists.versions.title',
    },
  },
  ...legacyRoutes,
];
