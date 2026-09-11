import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { TENANT_ROLE_PERMISSIONS } from './tenant-roles.permissions';

export const tenantRolesRoutes: Routes = createCrudRoutes({
  namespace: 'tenantRoles',
  permissions: TENANT_ROLE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/tenant-role-list/tenant-role-list.component').then(
        (module) => module.TenantRoleListComponent,
      ),
    form: () =>
      import('./pages/tenant-role-form/tenant-role-form.component').then(
        (module) => module.TenantRoleFormComponent,
      ),
    detail: () =>
      import('./pages/tenant-role-detail/tenant-role-detail.component').then(
        (module) => module.TenantRoleDetailComponent,
      ),
  },
});
