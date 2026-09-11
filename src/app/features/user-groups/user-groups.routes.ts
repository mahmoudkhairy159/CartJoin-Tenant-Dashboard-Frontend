import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { USER_GROUP_PERMISSIONS } from '@features/price-lists/price-lists.permissions';

/**
 * Its own route tree, but the permissions and the service come from the
 * price-lists feature: the backend ships both resources in one module behind
 * one ACL file, and a group exists to be pointed at by a list.
 */
export const userGroupsRoutes: Routes = createCrudRoutes({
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
});
