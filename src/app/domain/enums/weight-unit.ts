// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/WeightUnit.php  (backed by int)

export const WeightUnit = {
  G: 1,
  KG: 2,
  LB: 3,
} as const;

export type WeightUnit = (typeof WeightUnit)[keyof typeof WeightUnit];

export const WeightUnitValues: readonly WeightUnit[] = Object.values(WeightUnit);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WeightUnitLabels: Record<WeightUnit, string> = {
  [WeightUnit.G]: 'G',
  [WeightUnit.KG]: 'Kg',
  [WeightUnit.LB]: 'Lb',
};

export function isWeightUnit(value: unknown): value is WeightUnit {
  return (WeightUnitValues as readonly unknown[]).includes(value);
}
