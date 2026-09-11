import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { TENANT_ADMIN_PERMISSIONS } from './tenant-admins.permissions';

export const tenantAdminsRoutes: Routes = createCrudRoutes({
  namespace: 'tenantAdmins',
  permissions: TENANT_ADMIN_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/tenant-admin-list/tenant-admin-list.component').then(
        (module) => module.TenantAdminListComponent,
      ),
    form: () =>
      import('./pages/tenant-admin-form/tenant-admin-form.component').then(
        (module) => module.TenantAdminFormComponent,
      ),
    detail: () =>
      import('./pages/tenant-admin-detail/tenant-admin-detail.component').then(
        (module) => module.TenantAdminDetailComponent,
      ),
  },
});
