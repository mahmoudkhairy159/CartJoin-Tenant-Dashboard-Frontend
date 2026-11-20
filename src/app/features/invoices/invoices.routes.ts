import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import {
  CREDIT_NOTE_PERMISSIONS,
  INVOICE_PERMISSIONS,
  INVOICE_SEQUENCE_PERMISSIONS,
  INVOICE_SETTINGS_PERMISSIONS,
} from './invoices.permissions';

/**
 * Invoices, with credit notes and settings as siblings.
 *
 * No parent permission: the three carry different keys, so a role may hold the
 * settings key without being able to read an invoice.
 *
 * No create and no edit for an invoice — it is issued by checkout. The settings
 * screen is a singleton with no list behind it.
 */
export const invoicesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/invoice-list/invoice-list.component').then(
        (module) => module.InvoiceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.list.title',
      breadcrumb: 'invoices.title',
    },
  },
  {
    // Both literals go before `:id`, or they parse as invoice ids.
    path: 'credit-notes',
    loadComponent: () =>
      import('./pages/credit-note-list/credit-note-list.component').then(
        (module) => module.CreditNoteListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CREDIT_NOTE_PERMISSIONS.show,
      title: 'creditNotes.list.title',
      breadcrumb: 'creditNotes.title',
    },
  },
  {
    path: 'credit-notes/:id',
    loadComponent: () =>
      import('./pages/credit-note-detail/credit-note-detail.component').then(
        (module) => module.CreditNoteDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CREDIT_NOTE_PERMISSIONS.show,
      title: 'creditNotes.detail.title',
      breadcrumb: 'creditNotes.title',
    },
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./pages/invoice-settings/invoice-settings.component').then(
        (module) => module.InvoiceSettingsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_SETTINGS_PERMISSIONS.manage,
      title: 'invoiceSettings.title',
      breadcrumb: 'invoiceSettings.title',
    },
  },
  {
    path: 'sequences',
    loadComponent: () =>
      import('./pages/invoice-sequence-integrity/invoice-sequence-integrity.component').then(
        (module) => module.InvoiceSequenceIntegrityComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_SEQUENCE_PERMISSIONS.show,
      title: 'invoices.sequences.title',
      breadcrumb: 'invoices.sequences.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/invoice-detail/invoice-detail.component').then(
        (module) => module.InvoiceDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.detail.title',
      breadcrumb: 'invoices.detail.title',
    },
  },
];
