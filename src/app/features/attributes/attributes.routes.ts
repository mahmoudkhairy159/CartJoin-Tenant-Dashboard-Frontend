import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { ATTRIBUTE_PERMISSIONS } from '@features/products/products.permissions';

/**
 * Three routes, not the usual four: values are edited inline on their
 * attribute, so there is no separate detail page to stop at on the way to the
 * form.
 *
 * Every route carries the same key, because the backend does: reads and writes
 * across all three controllers are gated on `catalog.attributes.manage` alone.
 */
export const attributesRoutes: Routes = [
  {
    path: '',
    canMatch: [permissionGuard],
    loadComponent: () =>
      import('./pages/attribute-list/attribute-list.component').then(
        (module) => module.AttributeListComponent,
      ),
    data: {
      permission: ATTRIBUTE_PERMISSIONS.manage,
      title: 'attributes.title',
      breadcrumb: 'attributes.title',
    },
  },
  {
    path: 'new',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/attribute-form/attribute-form.component').then(
        (module) => module.AttributeFormComponent,
      ),
    data: {
      permission: ATTRIBUTE_PERMISSIONS.manage,
      title: 'attributes.form.createTitle',
      breadcrumb: 'attributes.form.createTitle',
    },
  },
  {
    path: ':id/edit',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/attribute-form/attribute-form.component').then(
        (module) => module.AttributeFormComponent,
      ),
    data: {
      permission: ATTRIBUTE_PERMISSIONS.manage,
      title: 'attributes.form.editTitle',
      breadcrumb: 'attributes.form.editTitle',
    },
  },
];
