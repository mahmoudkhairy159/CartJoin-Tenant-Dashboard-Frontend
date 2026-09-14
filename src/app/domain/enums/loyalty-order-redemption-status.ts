// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyOrderRedemptionStatus.php  (backed by int)

export const LoyaltyOrderRedemptionStatus = {
  CONSUMED: 1,
  PARTIALLY_RESTORED: 2,
  RESTORED: 3,
} as const;

export type LoyaltyOrderRedemptionStatus = (typeof LoyaltyOrderRedemptionStatus)[keyof typeof LoyaltyOrderRedemptionStatus];

export const LoyaltyOrderRedemptionStatusValues: readonly LoyaltyOrderRedemptionStatus[] = Object.values(LoyaltyOrderRedemptionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyOrderRedemptionStatusLabels: Record<LoyaltyOrderRedemptionStatus, string> = {
  [LoyaltyOrderRedemptionStatus.CONSUMED]: 'Consumed',
  [LoyaltyOrderRedemptionStatus.PARTIALLY_RESTORED]: 'Partially Restored',
  [LoyaltyOrderRedemptionStatus.RESTORED]: 'Restored',
};

export function isLoyaltyOrderRedemptionStatus(value: unknown): value is LoyaltyOrderRedemptionStatus {
  return (LoyaltyOrderRedemptionStatusValues as readonly unknown[]).includes(value);
}
