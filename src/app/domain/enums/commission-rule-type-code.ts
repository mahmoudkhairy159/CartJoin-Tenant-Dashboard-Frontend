// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 04e44e81. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionRuleTypeCode.php  (backed by int)

export const CommissionRuleTypeCode = {
  PERCENTAGE: 1,
  FIXED: 2,
} as const;

export type CommissionRuleTypeCode = (typeof CommissionRuleTypeCode)[keyof typeof CommissionRuleTypeCode];

export const CommissionRuleTypeCodeValues: readonly CommissionRuleTypeCode[] = Object.values(CommissionRuleTypeCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionRuleTypeCodeLabels: Record<CommissionRuleTypeCode, string> = {
  [CommissionRuleTypeCode.PERCENTAGE]: 'Percentage',
  [CommissionRuleTypeCode.FIXED]: 'Fixed',
};

export function isCommissionRuleTypeCode(value: unknown): value is CommissionRuleTypeCode {
  return (CommissionRuleTypeCodeValues as readonly unknown[]).includes(value);
}
