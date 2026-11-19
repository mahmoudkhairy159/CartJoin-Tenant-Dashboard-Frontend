// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyTierStatus.php  (backed by int)

export const LoyaltyTierStatus = {
  ACTIVE: 1,
  INACTIVE: 2,
} as const;

export type LoyaltyTierStatus = (typeof LoyaltyTierStatus)[keyof typeof LoyaltyTierStatus];

export const LoyaltyTierStatusValues: readonly LoyaltyTierStatus[] = Object.values(LoyaltyTierStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyTierStatusLabels: Record<LoyaltyTierStatus, string> = {
  [LoyaltyTierStatus.ACTIVE]: 'Active',
  [LoyaltyTierStatus.INACTIVE]: 'Inactive',
};

export function isLoyaltyTierStatus(value: unknown): value is LoyaltyTierStatus {
  return (LoyaltyTierStatusValues as readonly unknown[]).includes(value);
}
