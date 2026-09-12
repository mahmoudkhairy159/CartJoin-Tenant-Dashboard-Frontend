import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Promotion/config/tenant_acl.php` — four keys, verified against
 * `PromotionController`'s middleware.
 *
 * **There is no `promotions.activate` key.** Activation is gated by
 * `promotions.update`, so a role that may edit a promotion may also take it
 * live. Worth stating because flash sales, the neighbouring feature, *do* give
 * their lifecycle verbs keys of their own — the two modules disagree.
 */
export const PROMOTION_PERMISSIONS = {
  show: 'promotions.show',
  create: 'promotions.create',
  /** Also gates `POST /promotions/{id}/activate`. */
  update: 'promotions.update',
  destroy: 'promotions.destroy',
} as const satisfies Record<string, PermissionKey>;
