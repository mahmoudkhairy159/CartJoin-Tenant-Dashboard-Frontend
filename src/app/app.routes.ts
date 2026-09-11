import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';

/**
 * Application routes.
 *
 * Two top-level branches: the unauthenticated `auth` area, and the shell that
 * every signed-in screen renders inside. Each feature is a lazy child of the
 * shell, gated by `permissionGuard` reading `data.permission`, and carries
 * `title` / `breadcrumb` i18n keys.
 *
 * Feature entries are added phase by phase alongside their nav entries. See
 * `tenant-dashboard-frontend-documentation/frontend-implementation-plan.md`.
 */
export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
        data: { title: 'profile.title', breadcrumb: 'profile.title' },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
    ],
  },
  {
    path: 'forbidden',
    loadComponent: () =>
      import('@features/forbidden/forbidden.component').then((module) => module.ForbiddenComponent),
    data: { title: 'errors.forbidden.title' },
  },
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title' },
  },
];
