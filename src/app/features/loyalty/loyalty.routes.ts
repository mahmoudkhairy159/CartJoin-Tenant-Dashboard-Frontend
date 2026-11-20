import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { LOYALTY_PERMISSIONS } from './loyalty.permissions';

/**
 * Not `createCrudRoutes`: the programme is a **singleton** with its own
 * lifecycle, tiers and accounts are separate resources addressed by **UUID**,
 * accounts have no create or edit at all, and the reports page stands on its
 * own permission set.
 *
 * `tiers/new` is declared before `tiers/:id`, or the word is captured as an
 * id — the same ordering the backend route file uses.
 */
export const loyaltyRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'program',
  },
  {
    path: 'program',
    loadComponent: () =>
      import('./pages/loyalty-program/loyalty-program.component').then(
        (module) => module.LoyaltyProgramComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.programShow,
      title: 'loyalty.program.title',
      breadcrumb: 'loyalty.program.title',
    },
  },
  {
    path: 'tiers',
    loadComponent: () =>
      import('./pages/loyalty-tier-list/loyalty-tier-list.component').then(
        (module) => module.LoyaltyTierListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.tiersShow,
      title: 'loyalty.tiers.title',
      breadcrumb: 'loyalty.tiers.title',
    },
  },
  {
    // Before `tiers/:id`, or `new` is captured as a tier uuid.
    path: 'tiers/new',
    loadComponent: () =>
      import('./pages/loyalty-tier-form/loyalty-tier-form.component').then(
        (module) => module.LoyaltyTierFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.tiersManage,
      title: 'loyalty.tiers.form.createTitle',
      breadcrumb: 'loyalty.tiers.form.createTitle',
    },
  },
  {
    path: 'tiers/:id',
    loadComponent: () =>
      import('./pages/loyalty-tier-form/loyalty-tier-form.component').then(
        (module) => module.LoyaltyTierFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.tiersManage,
      title: 'loyalty.tiers.form.editTitle',
      breadcrumb: 'loyalty.tiers.form.editTitle',
    },
  },
  {
    path: 'accounts',
    loadComponent: () =>
      import('./pages/loyalty-account-list/loyalty-account-list.component').then(
        (module) => module.LoyaltyAccountListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.accountsView,
      title: 'loyalty.accounts.title',
      breadcrumb: 'loyalty.accounts.title',
    },
  },
  {
    path: 'accounts/:id',
    loadComponent: () =>
      import('./pages/loyalty-account-detail/loyalty-account-detail.component').then(
        (module) => module.LoyaltyAccountDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.accountsView,
      title: 'loyalty.accounts.detail.title',
      breadcrumb: 'loyalty.accounts.detail.title',
    },
  },
  {
    // `accounts.adjust` gates both proposing an adjustment and reading this
    // queue — there is no separate view key.
    path: 'adjustments',
    loadComponent: () =>
      import('./pages/loyalty-adjustment-list/loyalty-adjustment-list.component').then(
        (module) => module.LoyaltyAdjustmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.accountsAdjust,
      title: 'loyalty.adjustments.title',
      breadcrumb: 'loyalty.adjustments.title',
    },
  },
  {
    // Four grants live on this page; `liability.view` is the one that makes it
    // worth opening at all, and each panel gates itself.
    path: 'reports',
    loadComponent: () =>
      import('./pages/loyalty-reports/loyalty-reports.component').then(
        (module) => module.LoyaltyReportsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: [LOYALTY_PERMISSIONS.liabilityView, LOYALTY_PERMISSIONS.reportsView,
        LOYALTY_PERMISSIONS.reconcile, LOYALTY_PERMISSIONS.export],
      title: 'loyalty.reports.title',
      breadcrumb: 'loyalty.reports.title',
    },
  },
];
