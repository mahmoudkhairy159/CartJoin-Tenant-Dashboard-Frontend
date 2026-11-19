// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyOutstandingPointsDisposition.php  (backed by int)

export const LoyaltyOutstandingPointsDisposition = {
  REDEEM_DURING_WIND_DOWN: 1,
  EXPIRE_AT_PUBLISHED_DEADLINE: 2,
  MIGRATE_TO_REPLACEMENT_PROGRAM: 3,
} as const;

export type LoyaltyOutstandingPointsDisposition = (typeof LoyaltyOutstandingPointsDisposition)[keyof typeof LoyaltyOutstandingPointsDisposition];

export const LoyaltyOutstandingPointsDispositionValues: readonly LoyaltyOutstandingPointsDisposition[] = Object.values(LoyaltyOutstandingPointsDisposition);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyOutstandingPointsDispositionLabels: Record<LoyaltyOutstandingPointsDisposition, string> = {
  [LoyaltyOutstandingPointsDisposition.REDEEM_DURING_WIND_DOWN]: 'Redeem During Wind Down',
  [LoyaltyOutstandingPointsDisposition.EXPIRE_AT_PUBLISHED_DEADLINE]: 'Expire At Published Deadline',
  [LoyaltyOutstandingPointsDisposition.MIGRATE_TO_REPLACEMENT_PROGRAM]: 'Migrate To Replacement Program',
};

export function isLoyaltyOutstandingPointsDisposition(value: unknown): value is LoyaltyOutstandingPointsDisposition {
  return (LoyaltyOutstandingPointsDispositionValues as readonly unknown[]).includes(value);
}
