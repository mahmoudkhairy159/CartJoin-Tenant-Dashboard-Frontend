import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SEARCH_QUERY_LOG_PERMISSIONS } from './search-query-log.permissions';

/** One route for one endpoint: the log is read-only and has no detail view. */
export const searchQueryLogRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/search-query-log-list/search-query-log-list.component').then(
        (module) => module.SearchQueryLogListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
      title: 'searchQueryLog.list.title',
      breadcrumb: 'searchQueryLog.title',
    },
  },
];
