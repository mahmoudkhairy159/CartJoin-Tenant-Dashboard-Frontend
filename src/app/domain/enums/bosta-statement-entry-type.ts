// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/ShippingProvider/App/Enums/BostaStatementEntryType.php  (backed by int)

export const BostaStatementEntryType = {
  COLLECTION: 1,
  TRANSFER: 2,
  FEE: 3,
  ADJUSTMENT: 4,
} as const;

export type BostaStatementEntryType = (typeof BostaStatementEntryType)[keyof typeof BostaStatementEntryType];

export const BostaStatementEntryTypeValues: readonly BostaStatementEntryType[] = Object.values(BostaStatementEntryType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BostaStatementEntryTypeLabels: Record<BostaStatementEntryType, string> = {
  [BostaStatementEntryType.COLLECTION]: 'Collection',
  [BostaStatementEntryType.TRANSFER]: 'Transfer',
  [BostaStatementEntryType.FEE]: 'Fee',
  [BostaStatementEntryType.ADJUSTMENT]: 'Adjustment',
};

export function isBostaStatementEntryType(value: unknown): value is BostaStatementEntryType {
  return (BostaStatementEntryTypeValues as readonly unknown[]).includes(value);
}
