// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionRuleType.php  (backed by string)

export const CommissionRuleType = {
  PERCENTAGE: 'percentage',
  FIXED: 'fixed',
} as const;

export type CommissionRuleType = (typeof CommissionRuleType)[keyof typeof CommissionRuleType];

export const CommissionRuleTypeValues: readonly CommissionRuleType[] = Object.values(CommissionRuleType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionRuleTypeLabels: Record<CommissionRuleType, string> = {
  [CommissionRuleType.PERCENTAGE]: 'Percentage',
  [CommissionRuleType.FIXED]: 'Fixed',
};

export function isCommissionRuleType(value: unknown): value is CommissionRuleType {
  return (CommissionRuleTypeValues as readonly unknown[]).includes(value);
}
