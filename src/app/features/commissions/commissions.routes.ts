import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { COMMISSION_PERMISSIONS } from './commissions.permissions';

/**
 * Commissions themselves: a read-only list and detail, plus the tools page
 * that carries the preview, the capture trigger and the export.
 *
 * `tools` is declared **before** `:id` so the word is not captured as a
 * numeric commission id — the same ordering the route file uses for `preview`
 * and `export`.
 */
export const commissionsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/commission-list/commission-list.component').then(
        (module) => module.CommissionListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.list.title',
      breadcrumb: 'commissions.title',
    },
  },
  {
    // Before `:id`, or the word is captured as a commission id.
    path: 'tools',
    loadComponent: () =>
      import('./pages/commission-preview/commission-preview.component').then(
        (module) => module.CommissionPreviewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      // The capture panel gates itself on `commission.manage`; opening the
      // page needs only `commission.show`.
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.tools.title',
      breadcrumb: 'commissions.tools.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/commission-detail/commission-detail.component').then(
        (module) => module.CommissionDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.detail.title',
      breadcrumb: 'commissions.detail.title',
    },
  },
];

/**
 * Commission rules live at their own top-level path because their permission
 * is different: `commission.manage` gates the whole resource, reads included.
 */
export const commissionRulesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/commission-rule-list/commission-rule-list.component').then(
        (module) => module.CommissionRuleListComponent,
      ),
    data: {
      title: 'commissions.rules.title',
      breadcrumb: 'commissions.rules.title',
    },
  },
  {
    // Before `:id`, or `new` is captured as a rule id.
    path: 'new',
    loadComponent: () =>
      import('./pages/commission-rule-form/commission-rule-form.component').then(
        (module) => module.CommissionRuleFormComponent,
      ),
    canDeactivate: [unsavedChangesGuard],
    data: {
      title: 'commissions.rules.form.createTitle',
      breadcrumb: 'commissions.rules.form.createTitle',
    },
  },
  {
    path: 'bulk',
    loadComponent: () =>
      import('./pages/commission-rule-form/commission-rule-form.component').then(
        (module) => module.CommissionRuleFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.manage,
      bulk: true,
      title: 'commissions.rules.bulk.title',
      breadcrumb: 'commissions.rules.bulk.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/commission-rule-form/commission-rule-form.component').then(
        (module) => module.CommissionRuleFormComponent,
      ),
    canDeactivate: [unsavedChangesGuard],
    data: {
      title: 'commissions.rules.form.editTitle',
      breadcrumb: 'commissions.rules.form.editTitle',
    },
  },
];

/** Reading the adjustments is `commission.show`; the form gates itself. */
export const commissionAdjustmentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/commission-adjustment-list/commission-adjustment-list.component').then(
        (module) => module.CommissionAdjustmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.adjustments.title',
      breadcrumb: 'commissions.adjustments.title',
    },
  },
];
