// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyRiskAlertStatus.php  (backed by int)

export const LoyaltyRiskAlertStatus = {
  OPEN: 1,
  INVESTIGATING: 2,
  RESOLVED: 3,
  DISMISSED: 4,
} as const;

export type LoyaltyRiskAlertStatus = (typeof LoyaltyRiskAlertStatus)[keyof typeof LoyaltyRiskAlertStatus];

export const LoyaltyRiskAlertStatusValues: readonly LoyaltyRiskAlertStatus[] = Object.values(LoyaltyRiskAlertStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyRiskAlertStatusLabels: Record<LoyaltyRiskAlertStatus, string> = {
  [LoyaltyRiskAlertStatus.OPEN]: 'Open',
  [LoyaltyRiskAlertStatus.INVESTIGATING]: 'Investigating',
  [LoyaltyRiskAlertStatus.RESOLVED]: 'Resolved',
  [LoyaltyRiskAlertStatus.DISMISSED]: 'Dismissed',
};

export function isLoyaltyRiskAlertStatus(value: unknown): value is LoyaltyRiskAlertStatus {
  return (LoyaltyRiskAlertStatusValues as readonly unknown[]).includes(value);
}
