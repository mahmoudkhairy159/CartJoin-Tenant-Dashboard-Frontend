import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { TENANT_BRANCH_PERMISSIONS } from './tenant-branches.permissions';

/**
 * The four routes of the tenant-branches feature — list, create, detail,
 * edit. Branches have no active state, so there is deliberately no extra
 * toggle route (R-105).
 */
export const tenantBranchesRoutes: Routes = createCrudRoutes({
  namespace: 'tenantBranches',
  permissions: TENANT_BRANCH_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/tenant-branch-list/tenant-branch-list.component').then(
        (module) => module.TenantBranchListComponent,
      ),
    form: () =>
      import('./pages/tenant-branch-form/tenant-branch-form.component').then(
        (module) => module.TenantBranchFormComponent,
      ),
    detail: () =>
      import('./pages/tenant-branch-detail/tenant-branch-detail.component').then(
        (module) => module.TenantBranchDetailComponent,
      ),
  },
});
