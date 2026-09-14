// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Coupon/App/Enums/CouponRedemptionStatus.php  (backed by string)

export const CouponRedemptionStatus = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  RELEASED: 'released',
} as const;

export type CouponRedemptionStatus = (typeof CouponRedemptionStatus)[keyof typeof CouponRedemptionStatus];

export const CouponRedemptionStatusValues: readonly CouponRedemptionStatus[] = Object.values(CouponRedemptionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CouponRedemptionStatusLabels: Record<CouponRedemptionStatus, string> = {
  [CouponRedemptionStatus.PENDING]: 'Pending',
  [CouponRedemptionStatus.CONFIRMED]: 'Confirmed',
  [CouponRedemptionStatus.RELEASED]: 'Released',
};

export function isCouponRedemptionStatus(value: unknown): value is CouponRedemptionStatus {
  return (CouponRedemptionStatusValues as readonly unknown[]).includes(value);
}
