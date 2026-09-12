import { Routes } from '@angular/router';

/**
 * **No `permissionGuard` anywhere.** Every route in
 * `Modules/Notification/routes/tenant-api.php` is `auth:tenant-api` only and
 * the module ships no `tenant_acl.php`, so an operator's own inbox and their
 * own subscription preferences are not gated — see
 * `notifications.permissions.ts`, which exists to record exactly that.
 *
 * `inbox` rather than `''` because the header bell links to
 * `/notifications/inbox`, and a bare `/notifications` would otherwise be a
 * second address for the same screen.
 */
export const notificationsRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inbox' },
  {
    path: 'inbox',
    loadComponent: () =>
      import('./pages/notification-inbox/notification-inbox.component').then(
        (module) => module.NotificationInboxComponent,
      ),
    data: {
      title: 'notifications.inbox.title',
      breadcrumb: 'notifications.inbox.title',
    },
  },
  {
    path: 'inbox/:id',
    loadComponent: () =>
      import('./pages/notification-detail/notification-detail.component').then(
        (module) => module.NotificationDetailComponent,
      ),
    data: {
      title: 'notifications.detail.title',
      breadcrumb: 'notifications.detail.title',
    },
  },
  {
    path: 'preferences',
    loadComponent: () =>
      import('./pages/notification-preferences/notification-preferences.component').then(
        (module) => module.NotificationPreferencesComponent,
      ),
    data: {
      title: 'notifications.preferences.title',
      breadcrumb: 'notifications.preferences.title',
    },
  },
];
