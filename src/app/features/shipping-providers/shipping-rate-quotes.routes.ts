import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SHIPPING_RATE_QUOTE_PERMISSIONS } from './shipping-providers.permissions';

/**
 * List and create only. There is no update route on this resource, and `show`
 * returns exactly what the row already carries — so a quote is recorded, read
 * in the list, and deleted.
 */
export const shippingRateQuotesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/rate-quote-list/rate-quote-list.component').then(
        (module) => module.RateQuoteListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPPING_RATE_QUOTE_PERMISSIONS.show,
      title: 'shippingRateQuotes.list.title',
      breadcrumb: 'shippingRateQuotes.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/rate-quote-form/rate-quote-form.component').then(
        (module) => module.RateQuoteFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SHIPPING_RATE_QUOTE_PERMISSIONS.create,
      title: 'shippingRateQuotes.form.createTitle',
      breadcrumb: 'shippingRateQuotes.form.createTitle',
    },
  },
];
