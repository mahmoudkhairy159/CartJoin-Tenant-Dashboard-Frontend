// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Coupon/App/Enums/CouponType.php  (backed by string)

export const CouponType = {
  PERCENTAGE: 'percentage',
  FIXED: 'fixed',
  FREE_SHIPPING: 'free_shipping',
} as const;

export type CouponType = (typeof CouponType)[keyof typeof CouponType];

export const CouponTypeValues: readonly CouponType[] = Object.values(CouponType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CouponTypeLabels: Record<CouponType, string> = {
  [CouponType.PERCENTAGE]: 'Percentage',
  [CouponType.FIXED]: 'Fixed',
  [CouponType.FREE_SHIPPING]: 'Free Shipping',
};

export function isCouponType(value: unknown): value is CouponType {
  return (CouponTypeValues as readonly unknown[]).includes(value);
}
