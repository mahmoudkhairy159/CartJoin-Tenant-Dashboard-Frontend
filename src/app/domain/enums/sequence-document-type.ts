// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/SequenceDocumentType.php  (backed by int)

export const SequenceDocumentType = {
  INVOICE: 1,
  CREDIT_NOTE: 2,
} as const;

export type SequenceDocumentType = (typeof SequenceDocumentType)[keyof typeof SequenceDocumentType];

export const SequenceDocumentTypeValues: readonly SequenceDocumentType[] = Object.values(SequenceDocumentType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SequenceDocumentTypeLabels: Record<SequenceDocumentType, string> = {
  [SequenceDocumentType.INVOICE]: 'Invoice',
  [SequenceDocumentType.CREDIT_NOTE]: 'Credit Note',
};

export function isSequenceDocumentType(value: unknown): value is SequenceDocumentType {
  return (SequenceDocumentTypeValues as readonly unknown[]).includes(value);
}
