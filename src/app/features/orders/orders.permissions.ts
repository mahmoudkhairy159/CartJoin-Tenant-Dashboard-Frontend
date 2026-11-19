import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Order and Invoice module ACLs, applied by route middleware.
 *
 * Two shapes worth noting, because permission keys are opaque and these do not
 * follow the usual `resource.action` pattern: **`orders.update_status`** and
 * **`orders.add_note`** are snake-cased, while `orders.cancel` and
 * `orders.export` are not.
 *
 * `orders.export` covers starting, checking, and downloading private exports.
 * `orders.amend` also covers staff review of buyer change requests.
 */
export const ORDER_PERMISSIONS = {
  show: 'orders.show',
  updateStatus: 'orders.update_status',
  cancel: 'orders.cancel',
  addNote: 'orders.add_note',
  amend: 'orders.amend',
  export: 'orders.export',
  manageDrafts: 'order-drafts.manage',
} as const satisfies Record<string, PermissionKey>;
