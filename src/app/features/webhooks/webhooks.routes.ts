import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { WEBHOOK_DELIVERY_PERMISSIONS, WEBHOOK_PERMISSIONS } from './webhooks.permissions';

/**
 * Five routes: the standard four plus one delivery detail nested under its
 * webhook, because that is how the API addresses a delivery —
 * `/webhooks/{id}/deliveries/{publicId}` — and the delivery's own permission
 * key (`webhook-deliveries.show`) gates that route rather than `webhooks.show`.
 *
 * `:deliveryId` is an opaque `public_id`, not a number, so nothing here
 * constrains it to digits.
 */
export const webhooksRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/webhook-list/webhook-list.component').then(
        (module) => module.WebhookListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.show,
      title: 'webhooks.list.title',
      breadcrumb: 'webhooks.title',
    },
  },
  {
    path: 'reconciliation',
    loadComponent: () =>
      import('./pages/webhook-reconciliation.component').then((module) => module.WebhookReconciliationComponent),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_DELIVERY_PERMISSIONS.show,
      title: 'webhooks.reconciliation.title',
      breadcrumb: 'webhooks.reconciliation.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/webhook-form/webhook-form.component').then(
        (module) => module.WebhookFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.create,
      title: 'webhooks.form.createTitle',
      breadcrumb: 'webhooks.form.createTitle',
    },
  },
  // Before `:id`, so the more specific path is not shadowed.
  {
    path: ':id/deliveries/:deliveryId',
    loadComponent: () =>
      import('./pages/webhook-delivery-detail/webhook-delivery-detail.component').then(
        (module) => module.WebhookDeliveryDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_DELIVERY_PERMISSIONS.show,
      title: 'webhooks.delivery.title',
      breadcrumb: 'webhooks.delivery.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./pages/webhook-form/webhook-form.component').then(
        (module) => module.WebhookFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.update,
      title: 'webhooks.form.editTitle',
      breadcrumb: 'webhooks.form.editTitle',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/webhook-detail/webhook-detail.component').then(
        (module) => module.WebhookDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.show,
      title: 'webhooks.detail.title',
      breadcrumb: 'webhooks.detail.title',
    },
  },
];
