import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REPORT_PERMISSIONS } from './reports.permissions';

/**
 * One screen, addressed by report type so a view is shareable.
 *
 * The empty path redirects to `revenue` rather than rendering a chooser: there
 * is no index endpoint, the ten types are a client-side list, and a chooser
 * would duplicate the type select the screen already has.
 */
export const reportsRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'revenue' },
  {
    path: 'customer-cohorts',
    loadComponent: () =>
      import('./cohorts/cohort-report.component').then((module) => module.CohortReportComponent),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'cohortReports.title',
      breadcrumb: 'cohortReports.title',
    },
  },
  {
    path: 'shopping-funnel',
    loadComponent: () =>
      import('./shopping-funnel/funnel-report.component').then(
        (module) => module.FunnelReportComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'shoppingFunnel.title',
      breadcrumb: 'shoppingFunnel.title',
    },
  },
  {
    path: 'order-operations',
    loadComponent: () => import('./order-operations/operations-report.component').then(module => module.OperationsReportComponent),
    canMatch: [permissionGuard],
    data: { permission: REPORT_PERMISSIONS.show, title: 'orderOperations.title', breadcrumb: 'orderOperations.title' },
  },
  {
    path: 'merchant-lifecycle',
    loadComponent: () => import('./merchant-lifecycle/lifecycle-report.component').then(module => module.LifecycleReportComponent),
    canMatch: [permissionGuard],
    data: { permission: REPORT_PERMISSIONS.show, title: 'merchantLifecycle.title', breadcrumb: 'merchantLifecycle.title' },
  },
  {
    path: 'banner-performance',
    loadComponent: () => import('./banner-performance/banner-performance.component').then(
      (module) => module.BannerPerformanceComponent,
    ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'bannerPerformance.title',
      breadcrumb: 'bannerPerformance.title',
    },
  },
  {
    path: 'branch-operations',
    loadComponent: () => import('./branch-operations/branch-operations-report.component').then(
      (module) => module.BranchOperationsReportComponent,
    ),
    canMatch: [permissionGuard],
    data: { permission: REPORT_PERMISSIONS.show, title: 'reports.branchOperations.title', breadcrumb: 'reports.branchOperations.title' },
  },
  {
    path: 'export-history',
    loadComponent: () => import('./pages/report-export-operations.component').then(
      (module) => module.ReportExportOperationsComponent,
    ),
    canMatch: [permissionGuard],
    data: { permission: REPORT_PERMISSIONS.export, title: 'reportExportOperations.title' },
  },
  {
    path: ':type',
    loadComponent: () =>
      import('./pages/report-view/report-view.component').then(
        (module) => module.ReportViewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'reports.title',
      breadcrumb: 'reports.title',
    },
  },
];
