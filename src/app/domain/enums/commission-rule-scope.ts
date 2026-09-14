// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionRuleScope.php  (backed by string)

export const CommissionRuleScope = {
  TENANT: 'tenant',
  VENDOR: 'vendor',
  CATEGORY: 'category',
  PRODUCT: 'product',
} as const;

export type CommissionRuleScope = (typeof CommissionRuleScope)[keyof typeof CommissionRuleScope];

export const CommissionRuleScopeValues: readonly CommissionRuleScope[] = Object.values(CommissionRuleScope);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionRuleScopeLabels: Record<CommissionRuleScope, string> = {
  [CommissionRuleScope.TENANT]: 'Tenant',
  [CommissionRuleScope.VENDOR]: 'Vendor',
  [CommissionRuleScope.CATEGORY]: 'Category',
  [CommissionRuleScope.PRODUCT]: 'Product',
};

export function isCommissionRuleScope(value: unknown): value is CommissionRuleScope {
  return (CommissionRuleScopeValues as readonly unknown[]).includes(value);
}
