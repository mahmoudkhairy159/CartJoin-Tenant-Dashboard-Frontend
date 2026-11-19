import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Order/config/tenant_acl.php` — five keys, applied as route
 * middleware rather than in a controller constructor.
 *
 * Two shapes worth noting, because permission keys are opaque and these do not
 * follow the usual `resource.action` pattern: **`orders.update_status`** and
 * **`orders.add_note`** are snake-cased, while `orders.cancel` and
 * `orders.export` are not.
 *
 * There is no create, update or destroy key, because there are no such routes.
 * An order is placed by a customer; the store moves it through its lifecycle
 * and annotates it, and that is all.
 *
 * `orders.export` covers starting, checking, and downloading private exports.
 */
export const ORDER_PERMISSIONS = {
  show: 'orders.show',
  updateStatus: 'orders.update_status',
  cancel: 'orders.cancel',
  addNote: 'orders.add_note',
  export: 'orders.export',
  manageDrafts: 'order-drafts.manage',
} as const satisfies Record<string, PermissionKey>;
