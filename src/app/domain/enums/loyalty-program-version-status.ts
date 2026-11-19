// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyProgramVersionStatus.php  (backed by int)

export const LoyaltyProgramVersionStatus = {
  DRAFT: 1,
  PENDING_APPROVAL: 2,
  SCHEDULED: 3,
  ACTIVE: 4,
  RETIRED: 5,
} as const;

export type LoyaltyProgramVersionStatus = (typeof LoyaltyProgramVersionStatus)[keyof typeof LoyaltyProgramVersionStatus];

export const LoyaltyProgramVersionStatusValues: readonly LoyaltyProgramVersionStatus[] = Object.values(LoyaltyProgramVersionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyProgramVersionStatusLabels: Record<LoyaltyProgramVersionStatus, string> = {
  [LoyaltyProgramVersionStatus.DRAFT]: 'Draft',
  [LoyaltyProgramVersionStatus.PENDING_APPROVAL]: 'Pending Approval',
  [LoyaltyProgramVersionStatus.SCHEDULED]: 'Scheduled',
  [LoyaltyProgramVersionStatus.ACTIVE]: 'Active',
  [LoyaltyProgramVersionStatus.RETIRED]: 'Retired',
};

export function isLoyaltyProgramVersionStatus(value: unknown): value is LoyaltyProgramVersionStatus {
  return (LoyaltyProgramVersionStatusValues as readonly unknown[]).includes(value);
}
