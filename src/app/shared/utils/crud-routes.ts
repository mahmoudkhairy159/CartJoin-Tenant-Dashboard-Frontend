import { Type } from '@angular/core';
import { Routes } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

/** The three permissions a standard CRUD resource routes on. */
export interface CrudRoutePermissions {
  show: PermissionKey;
  create: PermissionKey;
  update: PermissionKey;
}

/** Resolves a lazily-imported standalone page component. */
export type ComponentLoader = () => Promise<Type<unknown>>;

/** Lazy component loaders, matching the canonical `pages/` layout. */
export interface CrudRouteLoaders {
  list: ComponentLoader;
  form: ComponentLoader;
  /**
   * Optional. Omit it for a resource whose `show` response carries nothing the
   * list row does not already have — product prices, for instance, where a
   * detail page would be a second request to see the same six fields. The
   * `:id` route is then not declared at all, so `/thing/7` falls through to
   * not-found rather than rendering a blank page.
   */
  detail?: ComponentLoader;
}

export interface CrudRoutesConfig {
  /**
   * The feature's i18n namespace (`roles`, `brands`, …). Route titles and
   * breadcrumbs are derived from it, matching the catalogue convention:
   * `<ns>.title`, `<ns>.list.title`, `<ns>.detail.title`,
   * `<ns>.form.createTitle`, `<ns>.form.editTitle`.
   */
  namespace: string;
  permissions: CrudRoutePermissions;
  loaders: CrudRouteLoaders;
}

/**
 * The four routes every CRUD feature declares — list, create, detail, edit —
 * with the guards and `data` shape §15 requires: `permission` on all four,
 * `unsavedChangesGuard` on both form routes, and `title` + `breadcrumb` keys.
 *
 * Written out per feature this is ~60 near-identical lines; with 54 features
 * left it is the single most-copied file in the app. Features with extra routes
 * spread the result and append:
 *
 * ```ts
 * export const brandsRoutes: Routes = [
 *   ...createCrudRoutes({ namespace: 'brands', permissions, loaders }),
 *   { path: ':id/media', ... },
 * ];
 * ```
 */
export function createCrudRoutes(config: CrudRoutesConfig): Routes {
  const { namespace, permissions, loaders } = config;

  return [
    {
      path: '',
      loadComponent: loaders.list,
      canMatch: [permissionGuard],
      data: {
        permission: permissions.show,
        title: `${namespace}.list.title`,
        breadcrumb: `${namespace}.title`,
      },
    },
    {
      path: 'new',
      loadComponent: loaders.form,
      canMatch: [permissionGuard],
      canDeactivate: [unsavedChangesGuard],
      data: {
        permission: permissions.create,
        title: `${namespace}.form.createTitle`,
        breadcrumb: `${namespace}.form.createTitle`,
      },
    },
    // Declared only when the feature has a detail page, and before `:id/edit`
    // so the more specific path is not shadowed.
    ...(loaders.detail
      ? [
          {
            path: ':id',
            loadComponent: loaders.detail,
            canMatch: [permissionGuard],
            data: {
              permission: permissions.show,
              title: `${namespace}.detail.title`,
              breadcrumb: `${namespace}.detail.title`,
            },
          },
        ]
      : []),
    {
      path: ':id/edit',
      loadComponent: loaders.form,
      canMatch: [permissionGuard],
      canDeactivate: [unsavedChangesGuard],
      data: {
        permission: permissions.update,
        title: `${namespace}.form.editTitle`,
        breadcrumb: `${namespace}.form.editTitle`,
      },
    },
  ];
}
