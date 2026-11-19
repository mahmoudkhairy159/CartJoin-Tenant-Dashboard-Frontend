// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyProgramStatus.php  (backed by int)

export const LoyaltyProgramStatus = {
  DRAFT: 1,
  SCHEDULED: 2,
  ACTIVE: 3,
  PAUSED: 4,
  WINDING_DOWN: 5,
  INACTIVE: 6,
} as const;

export type LoyaltyProgramStatus = (typeof LoyaltyProgramStatus)[keyof typeof LoyaltyProgramStatus];

export const LoyaltyProgramStatusValues: readonly LoyaltyProgramStatus[] = Object.values(LoyaltyProgramStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyProgramStatusLabels: Record<LoyaltyProgramStatus, string> = {
  [LoyaltyProgramStatus.DRAFT]: 'Draft',
  [LoyaltyProgramStatus.SCHEDULED]: 'Scheduled',
  [LoyaltyProgramStatus.ACTIVE]: 'Active',
  [LoyaltyProgramStatus.PAUSED]: 'Paused',
  [LoyaltyProgramStatus.WINDING_DOWN]: 'Winding Down',
  [LoyaltyProgramStatus.INACTIVE]: 'Inactive',
};

export function isLoyaltyProgramStatus(value: unknown): value is LoyaltyProgramStatus {
  return (LoyaltyProgramStatusValues as readonly unknown[]).includes(value);
}
