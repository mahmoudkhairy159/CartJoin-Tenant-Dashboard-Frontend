import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Coupon/config/tenant_acl.php` — six keys, verified against
 * `CouponController`'s middleware.
 *
 * Two are worth stating rather than rediscovering:
 *
 * - **`coupons.redemptions.show` has three segments**, and it gates the nested
 *   redemptions route alone. A role may read coupons without being able to see
 *   who used them — reasonable, since a redemption names a customer and an
 *   order. Permission keys are opaque and never parsed (hard rule 7); this is
 *   another key whose shape is not `resource.action`.
 * - **Export is its own grant.** `coupons.show` does not imply
 *   `coupons.export`, so the export control is gated separately from the list
 *   it exports.
 */
export const COUPON_PERMISSIONS = {
  show: 'coupons.show',
  create: 'coupons.create',
  update: 'coupons.update',
  destroy: 'coupons.destroy',
  /** The nested `/coupons/{id}/redemptions` route only. */
  redemptions: 'coupons.redemptions.show',
  export: 'coupons.export',
} as const satisfies Record<string, PermissionKey>;
