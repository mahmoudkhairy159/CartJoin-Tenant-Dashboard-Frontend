// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyAccountStatus.php  (backed by int)

export const LoyaltyAccountStatus = {
  ACTIVE: 1,
  SUSPENDED: 2,
  CLOSED: 3,
} as const;

export type LoyaltyAccountStatus = (typeof LoyaltyAccountStatus)[keyof typeof LoyaltyAccountStatus];

export const LoyaltyAccountStatusValues: readonly LoyaltyAccountStatus[] = Object.values(LoyaltyAccountStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyAccountStatusLabels: Record<LoyaltyAccountStatus, string> = {
  [LoyaltyAccountStatus.ACTIVE]: 'Active',
  [LoyaltyAccountStatus.SUSPENDED]: 'Suspended',
  [LoyaltyAccountStatus.CLOSED]: 'Closed',
};

export function isLoyaltyAccountStatus(value: unknown): value is LoyaltyAccountStatus {
  return (LoyaltyAccountStatusValues as readonly unknown[]).includes(value);
}
