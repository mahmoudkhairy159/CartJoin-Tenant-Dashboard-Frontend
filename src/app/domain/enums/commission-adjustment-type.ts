// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionAdjustmentType.php  (backed by int)

export const CommissionAdjustmentType = {
  REFUND: 1,
  RETURN: 2,
  CORRECTION: 3,
  GOODWILL: 4,
  MANUAL: 5,
} as const;

export type CommissionAdjustmentType = (typeof CommissionAdjustmentType)[keyof typeof CommissionAdjustmentType];

export const CommissionAdjustmentTypeValues: readonly CommissionAdjustmentType[] = Object.values(CommissionAdjustmentType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionAdjustmentTypeLabels: Record<CommissionAdjustmentType, string> = {
  [CommissionAdjustmentType.REFUND]: 'Refund',
  [CommissionAdjustmentType.RETURN]: 'Return',
  [CommissionAdjustmentType.CORRECTION]: 'Correction',
  [CommissionAdjustmentType.GOODWILL]: 'Goodwill',
  [CommissionAdjustmentType.MANUAL]: 'Manual',
};

export function isCommissionAdjustmentType(value: unknown): value is CommissionAdjustmentType {
  return (CommissionAdjustmentTypeValues as readonly unknown[]).includes(value);
}
