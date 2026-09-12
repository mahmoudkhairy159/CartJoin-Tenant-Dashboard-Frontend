import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/FlashSale/config/tenant_acl.php` — seven keys, verified against
 * both controllers' middleware.
 *
 * **Each lifecycle verb has a key of its own**: `activate`, `end` and `cancel`
 * are three separate grants, so a role may be allowed to end a running sale
 * without being allowed to start one. Promotions, the neighbouring feature,
 * does the opposite and folds activation into `update` — the two modules
 * disagree, and neither shape can be inferred from the other.
 *
 * The **products sub-resource has no keys of its own**: reading the product
 * list is `flash-sales.show`, and adding or removing one is
 * `flash-sales.update`.
 */
export const FLASH_SALE_PERMISSIONS = {
  show: 'flash-sales.show',
  create: 'flash-sales.create',
  /** Also gates adding and removing the sale's products. */
  update: 'flash-sales.update',
  destroy: 'flash-sales.destroy',
  activate: 'flash-sales.activate',
  end: 'flash-sales.end',
  cancel: 'flash-sales.cancel',
} as const satisfies Record<string, PermissionKey>;
