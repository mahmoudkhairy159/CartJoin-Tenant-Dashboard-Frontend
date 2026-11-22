import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';

/**
 * Its own route tree, but the permissions and the service come from the
 * price-lists feature: the backend ships both resources in one module behind
 * one ACL file, and a group exists to be pointed at by a list.
 */
export const userGroupsRoutes: Routes = [
  {
    path: 'segment-preview',
    canMatch: [permissionGuard],
    data: { permission: USER_GROUP_PERMISSIONS.manageMembers, title: 'userGroups.segment.title' },
    loadComponent: () => import('./pages/customer-segment-preview.component').then((module) => module.CustomerSegmentPreviewComponent),
  },
  {
    path: ':id/history',
    canMatch: [permissionGuard],
    data: { permission: USER_GROUP_PERMISSIONS.show, title: 'userGroups.history.title' },
    loadComponent: () => import('./pages/user-group-history.component').then((module) => module.UserGroupHistoryComponent),
  },
  {
    path: ':id/segment',
    canMatch: [permissionGuard],
    data: { permission: USER_GROUP_PERMISSIONS.manageMembers, title: 'userGroups.segment.title' },
    loadComponent: () => import('./pages/customer-segment-preview.component').then((module) => module.CustomerSegmentPreviewComponent),
  },
  ...createCrudRoutes({
  namespace: 'userGroups',
  permissions: USER_GROUP_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/user-group-list/user-group-list.component').then(
        (module) => module.UserGroupListComponent,
      ),
    form: () =>
      import('./pages/user-group-form/user-group-form.component').then(
        (module) => module.UserGroupFormComponent,
      ),
    detail: () =>
      import('./pages/user-group-detail/user-group-detail.component').then(
        (module) => module.UserGroupDetailComponent,
      ),
  },
  }),
];
