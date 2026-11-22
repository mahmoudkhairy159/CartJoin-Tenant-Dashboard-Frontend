import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Inventory/config/tenant_acl.php` — eight keys across four
 * resources, applied in each controller's constructor.
 *
 * The platform-admin surface has **one** key (`inventory.balances.show`) and
 * one route. Everything else here is tenant-only.
 *
 * Two asymmetries worth stating, because they decide which buttons exist:
 *
 * - **Adjustments have no update and no destroy key**, because they have no
 *   such routes. An adjustment is a record of something that happened.
 * - **Movements are read-only** — one key, one index route. Nothing writes a
 *   movement directly; they are a consequence of adjustments and orders.
 */
export const INVENTORY_PERMISSIONS = {
  locations: {
    show: 'inventory.locations.show',
    create: 'inventory.locations.create',
    update: 'inventory.locations.update',
    destroy: 'inventory.locations.destroy',
  },
  balances: {
    show: 'inventory.balances.show',
  },
  adjustments: {
    show: 'inventory.adjustments.show',
    create: 'inventory.adjustments.create',
  },
  movements: {
    show: 'inventory.movements.show',
  },
  transfers: {
    create: 'inventory.transfers.create',
  },
} as const satisfies Record<string, Record<string, PermissionKey>>;
