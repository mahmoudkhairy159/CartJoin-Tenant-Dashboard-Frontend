// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/PriceList/App/Enums/PriceListCsvKind.php  (backed by int)

export const PriceListCsvKind = {
  IMPORT: 1,
  EXPORT: 2,
} as const;

export type PriceListCsvKind = (typeof PriceListCsvKind)[keyof typeof PriceListCsvKind];

export const PriceListCsvKindValues: readonly PriceListCsvKind[] = Object.values(PriceListCsvKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PriceListCsvKindLabels: Record<PriceListCsvKind, string> = {
  [PriceListCsvKind.IMPORT]: 'Import',
  [PriceListCsvKind.EXPORT]: 'Export',
};

export function isPriceListCsvKind(value: unknown): value is PriceListCsvKind {
  return (PriceListCsvKindValues as readonly unknown[]).includes(value);
}
