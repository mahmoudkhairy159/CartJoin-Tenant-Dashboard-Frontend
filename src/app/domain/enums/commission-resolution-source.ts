// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionResolutionSource.php  (backed by string)

export const CommissionResolutionSource = {
  PRODUCT_RULE: 'product_rule',
  CATEGORY_RULE: 'category_rule',
  VENDOR_RULE: 'vendor_rule',
  TENANT_RULE: 'tenant_rule',
  VENDOR_CONTRACT: 'vendor_contract',
  PLATFORM_DEFAULT: 'platform_default',
  CONFIG_DEFAULT: 'config_default',
} as const;

export type CommissionResolutionSource = (typeof CommissionResolutionSource)[keyof typeof CommissionResolutionSource];

export const CommissionResolutionSourceValues: readonly CommissionResolutionSource[] = Object.values(CommissionResolutionSource);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionResolutionSourceLabels: Record<CommissionResolutionSource, string> = {
  [CommissionResolutionSource.PRODUCT_RULE]: 'Product Rule',
  [CommissionResolutionSource.CATEGORY_RULE]: 'Category Rule',
  [CommissionResolutionSource.VENDOR_RULE]: 'Vendor Rule',
  [CommissionResolutionSource.TENANT_RULE]: 'Tenant Rule',
  [CommissionResolutionSource.VENDOR_CONTRACT]: 'Vendor Contract',
  [CommissionResolutionSource.PLATFORM_DEFAULT]: 'Platform Default',
  [CommissionResolutionSource.CONFIG_DEFAULT]: 'Config Default',
};

export function isCommissionResolutionSource(value: unknown): value is CommissionResolutionSource {
  return (CommissionResolutionSourceValues as readonly unknown[]).includes(value);
}
