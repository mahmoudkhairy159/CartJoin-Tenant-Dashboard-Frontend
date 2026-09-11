import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import {
  TENANT_VENDOR_PERMISSIONS,
  VENDOR_PAYOUT_ACCOUNT_PERMISSIONS,
} from './tenant-vendors.permissions';

/**
 * `createCrudRoutes` does not fit: there is no create and no edit here. A
 * vendor registers itself, and what the store owns is the decision — which
 * lives on the detail page, not in a form.
 *
 * Addresses and payout accounts sit as siblings rather than tabs because they
 * are separately gated (`tenant-vendors.show` against
 * `vendor-payout-accounts.show`) and separately useful: a finance role may need
 * the payout list without caring which vendor is which.
 */
export const tenantVendorsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/tenant-vendor-list/tenant-vendor-list.component').then(
        (module) => module.TenantVendorListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: TENANT_VENDOR_PERMISSIONS.show,
      title: 'tenantVendors.list.title',
      breadcrumb: 'tenantVendors.title',
    },
  },
  {
    // Before `:id`, so the literal segment is not read as an association id.
    path: 'addresses',
    loadComponent: () =>
      import('./pages/vendor-address-list/vendor-address-list.component').then(
        (module) => module.VendorAddressListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      // Addresses have no key of their own; the vendor's read key covers them.
      permission: TENANT_VENDOR_PERMISSIONS.show,
      title: 'vendorAddresses.list.title',
      breadcrumb: 'vendorAddresses.title',
    },
  },
  {
    path: 'payout-accounts',
    loadComponent: () =>
      import('./pages/vendor-payout-account-list/vendor-payout-account-list.component').then(
        (module) => module.VendorPayoutAccountListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
      title: 'vendorPayoutAccounts.list.title',
      breadcrumb: 'vendorPayoutAccounts.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/tenant-vendor-detail/tenant-vendor-detail.component').then(
        (module) => module.TenantVendorDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: TENANT_VENDOR_PERMISSIONS.show,
      title: 'tenantVendors.detail.title',
      breadcrumb: 'tenantVendors.detail.title',
    },
  },
];
