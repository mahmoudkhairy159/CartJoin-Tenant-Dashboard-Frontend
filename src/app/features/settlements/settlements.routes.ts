import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import {
  PAYOUT_PERMISSIONS,
  PAYOUT_RECONCILIATION_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
  SETTLEMENT_SETTING_PERMISSIONS,
} from './settlements.permissions';

/**
 * Statements. Every verb beyond reading has its own key and gates itself on
 * the detail page, so the routes need only `settlements.show`.
 */
export const settlementsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/settlement-list/settlement-list.component').then(
        (module) => module.SettlementListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_PERMISSIONS.show,
      title: 'settlements.list.title',
      breadcrumb: 'settlements.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/settlement-detail/settlement-detail.component').then(
        (module) => module.SettlementDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_PERMISSIONS.show,
      title: 'settlements.detail.title',
      breadcrumb: 'settlements.detail.title',
    },
  },
];

/** Payouts are created by approving a statement, never from here. */
export const payoutsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payout-list/payout-list.component').then(
        (module) => module.PayoutListComponent,
      ),
    data: {
      title: 'settlements.payouts.title',
      breadcrumb: 'settlements.payouts.title',
    },
  },
  {
    path: 'reconciliation',
    loadComponent: () =>
      import('./pages/payout-reconciliation/payout-reconciliation.component').then(
        (module) => module.PayoutReconciliationComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYOUT_RECONCILIATION_PERMISSIONS.show,
      title: 'settlements.reconciliation.title',
      breadcrumb: 'settlements.reconciliation.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/payout-detail/payout-detail.component').then(
        (module) => module.PayoutDetailComponent,
      ),
    data: {
      // The transitions gate themselves on `payouts.update` and `payouts.retry`.
      title: 'settlements.payouts.detail.title',
      breadcrumb: 'settlements.payouts.detail.title',
    },
  },
];

/**
 * Settlement settings. The form's route parameter is a **vendor** id, not the
 * setting's own id, and `new` is declared before it so the word is not
 * captured as one.
 */
export const settlementSettingsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/settlement-setting-list/settlement-setting-list.component').then(
        (module) => module.SettlementSettingListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_SETTING_PERMISSIONS.show,
      title: 'settlements.settings.title',
      breadcrumb: 'settlements.settings.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/settlement-setting-form/settlement-setting-form.component').then(
        (module) => module.SettlementSettingFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SETTLEMENT_SETTING_PERMISSIONS.update,
      title: 'settlements.settings.form.createTitle',
      breadcrumb: 'settlements.settings.form.createTitle',
    },
  },
  {
    path: ':vendorId',
    loadComponent: () =>
      import('./pages/settlement-setting-form/settlement-setting-form.component').then(
        (module) => module.SettlementSettingFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SETTLEMENT_SETTING_PERMISSIONS.update,
      title: 'settlements.settings.form.editTitle',
      breadcrumb: 'settlements.settings.form.editTitle',
    },
  },
];

const loadSettlementExceptions = () =>
  import('./pages/settlement-exceptions/settlement-exceptions.component').then(
    (module) => module.SettlementExceptionsComponent,
  );

export const settlementExceptionsRoutes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: loadSettlementExceptions },
  { path: ':id', loadComponent: loadSettlementExceptions },
];
