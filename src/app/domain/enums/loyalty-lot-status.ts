// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyLotStatus.php  (backed by int)

export const LoyaltyLotStatus = {
  AVAILABLE: 1,
  RESERVED: 2,
  CONSUMED: 3,
  EXPIRED: 4,
  REVERSED: 5,
} as const;

export type LoyaltyLotStatus = (typeof LoyaltyLotStatus)[keyof typeof LoyaltyLotStatus];

export const LoyaltyLotStatusValues: readonly LoyaltyLotStatus[] = Object.values(LoyaltyLotStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyLotStatusLabels: Record<LoyaltyLotStatus, string> = {
  [LoyaltyLotStatus.AVAILABLE]: 'Available',
  [LoyaltyLotStatus.RESERVED]: 'Reserved',
  [LoyaltyLotStatus.CONSUMED]: 'Consumed',
  [LoyaltyLotStatus.EXPIRED]: 'Expired',
  [LoyaltyLotStatus.REVERSED]: 'Reversed',
};

export function isLoyaltyLotStatus(value: unknown): value is LoyaltyLotStatus {
  return (LoyaltyLotStatusValues as readonly unknown[]).includes(value);
}
