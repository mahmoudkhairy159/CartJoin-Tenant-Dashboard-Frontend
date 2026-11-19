import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SHIPPING_PROVIDER_PERMISSIONS } from './shipping-providers.permissions';

/**
 * Not `createCrudRoutes`: this resource has no create, no detail and no edit in
 * the usual sense. What it has is a list of bindings, a way to connect one, and
 * a credentials editor — three different permissions over three shapes.
 *
 * The credentials route is keyed by the **platform provider's** id, matching
 * every route in `Modules/ShippingProvider/routes/tenant-api.php`.
 */
export const shippingProvidersRoutes: Routes = [
  {
    path: 'cod-remittances',
    loadComponent: () =>
      import('./pages/cod-remittances/cod-remittances.component').then(
        (module) => module.CodRemittancesComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPPING_PROVIDER_PERMISSIONS.reconcileCod,
      title: 'codRemittances.title',
      breadcrumb: 'codRemittances.title',
    },
  },
  {
    path: '',
    loadComponent: () =>
      import('./pages/shipping-provider-list/shipping-provider-list.component').then(
        (module) => module.ShippingProviderListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPPING_PROVIDER_PERMISSIONS.show,
      title: 'shippingProviders.list.title',
      breadcrumb: 'shippingProviders.title',
    },
  },
  {
    path: 'connect',
    loadComponent: () =>
      import('./pages/shipping-provider-connect/shipping-provider-connect.component').then(
        (module) => module.ShippingProviderConnectComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SHIPPING_PROVIDER_PERMISSIONS.enable,
      title: 'shippingProviders.connect.title',
      breadcrumb: 'shippingProviders.connect.title',
    },
  },
  {
    path: ':providerId/credentials',
    loadComponent: () =>
      import('./pages/shipping-provider-credentials/shipping-provider-credentials.component').then(
        (module) => module.ShippingProviderCredentialsComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SHIPPING_PROVIDER_PERMISSIONS.credentials,
      title: 'shippingProviders.credentials.title',
      breadcrumb: 'shippingProviders.credentials.title',
    },
  },
];
