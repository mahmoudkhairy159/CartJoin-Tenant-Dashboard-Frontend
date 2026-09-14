// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/TaxTreatment.php  (backed by string)

export const TaxTreatment = {
  EXCLUSIVE: 'exclusive',
  INCLUSIVE: 'inclusive',
  INHERIT: 'inherit',
} as const;

export type TaxTreatment = (typeof TaxTreatment)[keyof typeof TaxTreatment];

export const TaxTreatmentValues: readonly TaxTreatment[] = Object.values(TaxTreatment);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TaxTreatmentLabels: Record<TaxTreatment, string> = {
  [TaxTreatment.EXCLUSIVE]: 'Exclusive',
  [TaxTreatment.INCLUSIVE]: 'Inclusive',
  [TaxTreatment.INHERIT]: 'Inherit',
};

export function isTaxTreatment(value: unknown): value is TaxTreatment {
  return (TaxTreatmentValues as readonly unknown[]).includes(value);
}
