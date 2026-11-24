import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { NOTIFICATION_CAMPAIGN_PERMISSIONS } from './notification-campaigns.permissions';

export const notificationsRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inbox' },
  {
    path: 'campaigns',
    canMatch: [permissionGuard],
    loadComponent: () => import('./pages/notification-campaigns/notification-campaigns.component').then(
      (module) => module.NotificationCampaignsComponent,
    ),
    data: {
      permission: NOTIFICATION_CAMPAIGN_PERMISSIONS.show,
      title: 'notificationCampaigns.title',
      breadcrumb: 'notificationCampaigns.title',
    },
  },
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
