import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SUPPORT_TICKET_PERMISSIONS } from './support-tickets.permissions';

/**
 * Two routes, not the usual four: this guard exposes neither a create nor a
 * standalone editor — tickets are raised by customers through the customer
 * guard, and no route deletes one.
 *
 * The whole write is `response`, `status` and `priority`, so the moderation
 * form lives **inline on the detail screen**, which is why
 * `unsavedChangesGuard` is attached to the detail route rather than to a
 * separate `:id/edit`.
 */
export const supportTicketsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/support-ticket-list/support-ticket-list.component').then(
        (module) => module.SupportTicketListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SUPPORT_TICKET_PERMISSIONS.show,
      title: 'supportTickets.list.title',
      breadcrumb: 'supportTickets.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/support-ticket-detail/support-ticket-detail.component').then(
        (module) => module.SupportTicketDetailComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SUPPORT_TICKET_PERMISSIONS.show,
      title: 'supportTickets.detail.title',
      breadcrumb: 'supportTickets.detail.title',
    },
  },
];
