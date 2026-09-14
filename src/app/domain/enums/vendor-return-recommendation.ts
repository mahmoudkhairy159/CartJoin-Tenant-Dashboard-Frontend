// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/VendorReturnRecommendation.php  (backed by int)

export const VendorReturnRecommendation = {
  APPROVE: 1,
  REJECT: 2,
} as const;

export type VendorReturnRecommendation = (typeof VendorReturnRecommendation)[keyof typeof VendorReturnRecommendation];

export const VendorReturnRecommendationValues: readonly VendorReturnRecommendation[] = Object.values(VendorReturnRecommendation);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorReturnRecommendationLabels: Record<VendorReturnRecommendation, string> = {
  [VendorReturnRecommendation.APPROVE]: 'Approve',
  [VendorReturnRecommendation.REJECT]: 'Reject',
};

export function isVendorReturnRecommendation(value: unknown): value is VendorReturnRecommendation {
  return (VendorReturnRecommendationValues as readonly unknown[]).includes(value);
}
