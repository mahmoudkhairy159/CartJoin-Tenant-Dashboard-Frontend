import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { USERS_PERMISSIONS } from './users.permissions';

export const usersRoutes: Routes = createCrudRoutes({
  namespace: 'users',
  permissions: USERS_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/user-list/user-list.component').then((module) => module.UserListComponent),
    form: () =>
      import('./pages/user-form/user-form.component').then((module) => module.UserFormComponent),
    detail: () =>
      import('./pages/user-detail/user-detail.component').then(
        (module) => module.UserDetailComponent,
      ),
  },
});
