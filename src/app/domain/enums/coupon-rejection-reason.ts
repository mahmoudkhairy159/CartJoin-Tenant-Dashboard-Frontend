// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Coupon/App/Enums/CouponRejectionReason.php  (backed by string)

export const CouponRejectionReason = {
  NOT_FOUND: 'not_found',
  INACTIVE: 'inactive',
  NOT_STARTED: 'not_started',
  EXPIRED: 'expired',
  USAGE_LIMIT_REACHED: 'usage_limit_reached',
  PER_USER_LIMIT_REACHED: 'per_user_limit_reached',
  BELOW_MINIMUM_ORDER: 'below_minimum_order',
  CURRENCY_MISMATCH: 'currency_mismatch',
  PRODUCT_NOT_ELIGIBLE: 'product_not_eligible',
  FIRST_ORDER_ONLY: 'first_order_only',
  NOT_STACKABLE: 'not_stackable',
  ZERO_DISCOUNT: 'zero_discount',
} as const;

export type CouponRejectionReason = (typeof CouponRejectionReason)[keyof typeof CouponRejectionReason];

export const CouponRejectionReasonValues: readonly CouponRejectionReason[] = Object.values(CouponRejectionReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CouponRejectionReasonLabels: Record<CouponRejectionReason, string> = {
  [CouponRejectionReason.NOT_FOUND]: 'Not Found',
  [CouponRejectionReason.INACTIVE]: 'Inactive',
  [CouponRejectionReason.NOT_STARTED]: 'Not Started',
  [CouponRejectionReason.EXPIRED]: 'Expired',
  [CouponRejectionReason.USAGE_LIMIT_REACHED]: 'Usage Limit Reached',
  [CouponRejectionReason.PER_USER_LIMIT_REACHED]: 'Per User Limit Reached',
  [CouponRejectionReason.BELOW_MINIMUM_ORDER]: 'Below Minimum Order',
  [CouponRejectionReason.CURRENCY_MISMATCH]: 'Currency Mismatch',
  [CouponRejectionReason.PRODUCT_NOT_ELIGIBLE]: 'Product Not Eligible',
  [CouponRejectionReason.FIRST_ORDER_ONLY]: 'First Order Only',
  [CouponRejectionReason.NOT_STACKABLE]: 'Not Stackable',
  [CouponRejectionReason.ZERO_DISCOUNT]: 'Zero Discount',
};

export function isCouponRejectionReason(value: unknown): value is CouponRejectionReason {
  return (CouponRejectionReasonValues as readonly unknown[]).includes(value);
}
