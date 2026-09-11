import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';

/**
 * `/inventory` lands on the first section the role can actually open.
 *
 * A plain `redirectTo: 'balances'` would strand a role holding only
 * `inventory.movements.show`: the target would not match and the request would
 * fall through to not-found. Guarding the redirect is not an option either —
 * Angular rejects `redirectTo` together with `canMatch`, because redirects are
 * resolved before guards run. So the destination is computed instead.
 */
function firstVisibleSection(): string {
  const permissions = inject(PermissionService);
  const role = inject(SessionStore).tenantAdmin()?.role;

  const sections: readonly [PermissionKey, string][] = [
    // Balances first: it is the question an operator opens inventory to answer.
    [INVENTORY_PERMISSIONS.balances.show, 'balances'],
    [INVENTORY_PERMISSIONS.locations.show, 'locations'],
    [INVENTORY_PERMISSIONS.adjustments.show, 'adjustments'],
    [INVENTORY_PERMISSIONS.movements.show, 'movements'],
  ];

  const match = sections.find(([permission]) => permissions.has(role, permission));

  // Nothing visible: fall through to the section the guard will bounce, which
  // routes to forbidden rather than silently showing an empty page.
  return match ? `/inventory/${match[1]}` : '/inventory/balances';
}

/**
 * Four sibling sections rather than one list with tabs, because they are four
 * separate endpoints with four separate permission keys: a role may see
 * balances without seeing locations, or movements without adjustments. Tabs
 * would have to hide themselves one by one; sibling routes let the nav and the
 * permission guard do it.
 *
 * `createCrudRoutes` is not used. It assumes one resource with the usual five
 * verbs, and none of these four has that shape — locations have no detail page,
 * adjustments have no edit, balances and movements have no detail at all.
 *
 * Balances lead, because that is the question an operator opens inventory to
 * answer.
 */
export const inventoryRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: () => firstVisibleSection() },

  {
    path: 'balances',
    loadComponent: () =>
      import('./pages/inventory-balance-list/inventory-balance-list.component').then(
        (module) => module.InventoryBalanceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.balances.show,
      title: 'inventory.balances.list.title',
      breadcrumb: 'inventory.balances.title',
    },
  },

  {
    path: 'locations',
    canMatch: [permissionGuard],
    data: { permission: INVENTORY_PERMISSIONS.locations.show },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/inventory-location-list/inventory-location-list.component').then(
            (module) => module.InventoryLocationListComponent,
          ),
        data: {
          title: 'inventory.locations.list.title',
          breadcrumb: 'inventory.locations.title',
        },
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./pages/inventory-location-form/inventory-location-form.component').then(
            (module) => module.InventoryLocationFormComponent,
          ),
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: {
          permission: INVENTORY_PERMISSIONS.locations.create,
          title: 'inventory.locations.form.createTitle',
          breadcrumb: 'inventory.locations.form.createTitle',
        },
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./pages/inventory-location-form/inventory-location-form.component').then(
            (module) => module.InventoryLocationFormComponent,
          ),
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: {
          permission: INVENTORY_PERMISSIONS.locations.update,
          title: 'inventory.locations.form.editTitle',
          breadcrumb: 'inventory.locations.form.editTitle',
        },
      },
    ],
  },

  {
    path: 'adjustments',
    canMatch: [permissionGuard],
    data: { permission: INVENTORY_PERMISSIONS.adjustments.show },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/inventory-adjustment-list/inventory-adjustment-list.component').then(
            (module) => module.InventoryAdjustmentListComponent,
          ),
        data: {
          title: 'inventory.adjustments.list.title',
          breadcrumb: 'inventory.adjustments.title',
        },
      },
      {
        // Before `:id`, or "new" parses as an id and the detail page 404s.
        path: 'new',
        loadComponent: () =>
          import('./pages/inventory-adjustment-form/inventory-adjustment-form.component').then(
            (module) => module.InventoryAdjustmentFormComponent,
          ),
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: {
          permission: INVENTORY_PERMISSIONS.adjustments.create,
          title: 'inventory.adjustments.form.title',
          breadcrumb: 'inventory.adjustments.form.title',
        },
      },
      {
        // No `:id/edit`: the resource has no update route.
        path: ':id',
        loadComponent: () =>
          import('./pages/inventory-adjustment-detail/inventory-adjustment-detail.component').then(
            (module) => module.InventoryAdjustmentDetailComponent,
          ),
        data: {
          title: 'inventory.adjustments.detail.title',
          breadcrumb: 'inventory.adjustments.detail.title',
        },
      },
    ],
  },

  {
    path: 'movements',
    loadComponent: () =>
      import('./pages/inventory-movement-list/inventory-movement-list.component').then(
        (module) => module.InventoryMovementListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.movements.show,
      title: 'inventory.movements.list.title',
      breadcrumb: 'inventory.movements.title',
    },
  },
];
