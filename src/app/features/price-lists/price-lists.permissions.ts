import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/PriceList/config/tenant_acl.php` covers two resources. Both carry a
 * **fifth key beyond the usual four**, for the nested collection:
 *
 * - `price_lists.manage_items` gates `syncItems` and `deleteItem`. Reading the
 *   items is gated on `price_lists.show` instead, so a role can see what a list
 *   contains without being able to change it.
 * - `user_groups.manage_members` gates `addMembers` and `removeMember`, with
 *   reading the members under `user_groups.show` on the same principle.
 *
 * That split is the reason the items and members tabs render their contents and
 * their edit controls from different keys.
 */
export const PRICE_LIST_PERMISSIONS = {
  show: 'price_lists.show',
  create: 'price_lists.create',
  update: 'price_lists.update',
  destroy: 'price_lists.destroy',
  manageItems: 'price_lists.manage_items',
  publish: 'price_lists.publish',
  manageContracts: 'price_lists.manage_contracts',
} as const satisfies Record<string, PermissionKey>;

export const USER_GROUP_PERMISSIONS = {
  show: 'user_groups.show',
  create: 'user_groups.create',
  update: 'user_groups.update',
  destroy: 'user_groups.destroy',
  manageMembers: 'user_groups.manage_members',
} as const satisfies Record<string, PermissionKey>;
