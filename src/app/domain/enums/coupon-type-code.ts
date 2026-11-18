// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Coupon/App/Enums/CouponTypeCode.php  (backed by int)

export const CouponTypeCode = {
  PERCENTAGE: 1,
  FIXED: 2,
  FREE_SHIPPING: 3,
} as const;

export type CouponTypeCode = (typeof CouponTypeCode)[keyof typeof CouponTypeCode];

export const CouponTypeCodeValues: readonly CouponTypeCode[] = Object.values(CouponTypeCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CouponTypeCodeLabels: Record<CouponTypeCode, string> = {
  [CouponTypeCode.PERCENTAGE]: 'Percentage',
  [CouponTypeCode.FIXED]: 'Fixed',
  [CouponTypeCode.FREE_SHIPPING]: 'Free Shipping',
};

export function isCouponTypeCode(value: unknown): value is CouponTypeCode {
  return (CouponTypeCodeValues as readonly unknown[]).includes(value);
}
