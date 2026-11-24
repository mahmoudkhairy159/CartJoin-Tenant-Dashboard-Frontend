import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SEO_PERMISSIONS, SEO_SETTINGS_ROUTE_PERMISSIONS } from './seo.permissions';

/**
 * Three screens, three permission keys — and no shared parent grant, because a
 * role may hold exactly one of them.
 *
 * The sitemap rebuild has a fourth key but no screen of its own: it is a single
 * button, and it lives on the settings page where it belongs.
 */
export const seoRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'redirects',
  },
  {
    path: 'redirects',
    loadComponent: () =>
      import('./pages/seo-redirect-list/seo-redirect-list.component').then(
        (module) => module.SeoRedirectListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEO_PERMISSIONS.redirects,
      title: 'seo.redirects.title',
      breadcrumb: 'seo.redirects.title',
    },
  },
  {
    path: 'meta',
    loadComponent: () =>
      import('./pages/seo-meta/seo-meta.component').then((module) => module.SeoMetaComponent),
    canMatch: [permissionGuard],
    // The override editor is a real form; without this a half-typed block was
    // discarded silently on navigation.
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SEO_PERMISSIONS.meta,
      title: 'seo.meta.title',
      breadcrumb: 'seo.meta.title',
    },
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./pages/seo-settings/seo-settings.component').then(
        (module) => module.SeoSettingsComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SEO_SETTINGS_ROUTE_PERMISSIONS,
      title: 'seo.settings.title',
      breadcrumb: 'seo.settings.title',
    },
  },
];
