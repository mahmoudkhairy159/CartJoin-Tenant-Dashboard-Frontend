import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TAX_PERMISSIONS } from './taxes.permissions';

const loadList = () =>
  import('./pages/tax-list/tax-list.component').then((module) => module.TaxListComponent);
const loadForm = () =>
  import('./pages/tax-form/tax-form.component').then((module) => module.TaxFormComponent);
const loadDetail = () =>
  import('./pages/tax-detail/tax-detail.component').then((module) => module.TaxDetailComponent);

export const taxRoutes: Routes = [
  {
    path: '',
    loadComponent: loadList,
    canMatch: [permissionGuard],
    data: {
      permission: TAX_PERMISSIONS.show,
      title: 'taxes.list.title',
      breadcrumb: 'taxes.title',
    },
  },
  {
    path: 'new',
    loadComponent: loadForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TAX_PERMISSIONS.create,
      title: 'taxes.form.createTitle',
      breadcrumb: 'taxes.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: loadDetail,
    canMatch: [permissionGuard],
    data: {
      permission: TAX_PERMISSIONS.show,
      title: 'taxes.detail.title',
      breadcrumb: 'taxes.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: loadForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TAX_PERMISSIONS.update,
      title: 'taxes.form.editTitle',
      breadcrumb: 'taxes.form.editTitle',
    },
  },
];
