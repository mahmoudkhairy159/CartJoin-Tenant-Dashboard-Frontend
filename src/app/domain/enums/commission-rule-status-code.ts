// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionRuleStatusCode.php  (backed by int)

export const CommissionRuleStatusCode = {
  ACTIVE: 1,
  INACTIVE: 2,
} as const;

export type CommissionRuleStatusCode = (typeof CommissionRuleStatusCode)[keyof typeof CommissionRuleStatusCode];

export const CommissionRuleStatusCodeValues: readonly CommissionRuleStatusCode[] = Object.values(CommissionRuleStatusCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionRuleStatusCodeLabels: Record<CommissionRuleStatusCode, string> = {
  [CommissionRuleStatusCode.ACTIVE]: 'Active',
  [CommissionRuleStatusCode.INACTIVE]: 'Inactive',
};

export function isCommissionRuleStatusCode(value: unknown): value is CommissionRuleStatusCode {
  return (CommissionRuleStatusCodeValues as readonly unknown[]).includes(value);
}
