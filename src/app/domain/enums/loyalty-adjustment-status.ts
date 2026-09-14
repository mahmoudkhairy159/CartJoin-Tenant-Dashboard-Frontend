// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyAdjustmentStatus.php  (backed by int)

export const LoyaltyAdjustmentStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
  POSTED: 4,
  CANCELLED: 5,
} as const;

export type LoyaltyAdjustmentStatus = (typeof LoyaltyAdjustmentStatus)[keyof typeof LoyaltyAdjustmentStatus];

export const LoyaltyAdjustmentStatusValues: readonly LoyaltyAdjustmentStatus[] = Object.values(LoyaltyAdjustmentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyAdjustmentStatusLabels: Record<LoyaltyAdjustmentStatus, string> = {
  [LoyaltyAdjustmentStatus.PENDING]: 'Pending',
  [LoyaltyAdjustmentStatus.APPROVED]: 'Approved',
  [LoyaltyAdjustmentStatus.REJECTED]: 'Rejected',
  [LoyaltyAdjustmentStatus.POSTED]: 'Posted',
  [LoyaltyAdjustmentStatus.CANCELLED]: 'Cancelled',
};

export function isLoyaltyAdjustmentStatus(value: unknown): value is LoyaltyAdjustmentStatus {
  return (LoyaltyAdjustmentStatusValues as readonly unknown[]).includes(value);
}
