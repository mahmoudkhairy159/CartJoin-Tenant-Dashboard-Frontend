// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionRuleStatus.php  (backed by string)

export const CommissionRuleStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type CommissionRuleStatus = (typeof CommissionRuleStatus)[keyof typeof CommissionRuleStatus];

export const CommissionRuleStatusValues: readonly CommissionRuleStatus[] = Object.values(CommissionRuleStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionRuleStatusLabels: Record<CommissionRuleStatus, string> = {
  [CommissionRuleStatus.ACTIVE]: 'Active',
  [CommissionRuleStatus.INACTIVE]: 'Inactive',
};

export function isCommissionRuleStatus(value: unknown): value is CommissionRuleStatus {
  return (CommissionRuleStatusValues as readonly unknown[]).includes(value);
}
