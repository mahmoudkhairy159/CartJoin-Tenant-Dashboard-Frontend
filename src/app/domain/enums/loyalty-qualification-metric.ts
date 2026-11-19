// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyQualificationMetric.php  (backed by int)

export const LoyaltyQualificationMetric = {
  ROLLING_POINTS: 1,
  ROLLING_SPEND: 2,
} as const;

export type LoyaltyQualificationMetric = (typeof LoyaltyQualificationMetric)[keyof typeof LoyaltyQualificationMetric];

export const LoyaltyQualificationMetricValues: readonly LoyaltyQualificationMetric[] = Object.values(LoyaltyQualificationMetric);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyQualificationMetricLabels: Record<LoyaltyQualificationMetric, string> = {
  [LoyaltyQualificationMetric.ROLLING_POINTS]: 'Rolling Points',
  [LoyaltyQualificationMetric.ROLLING_SPEND]: 'Rolling Spend',
};

export function isLoyaltyQualificationMetric(value: unknown): value is LoyaltyQualificationMetric {
  return (LoyaltyQualificationMetricValues as readonly unknown[]).includes(value);
}
