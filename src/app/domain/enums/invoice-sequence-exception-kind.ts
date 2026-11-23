// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/InvoiceSequenceExceptionKind.php  (backed by int)

export const InvoiceSequenceExceptionKind = {
  MISSING_COUNTER: 1,
  ORPHAN_COUNTER: 2,
  MISSING_RANGE: 3,
  OUT_OF_RANGE: 4,
  DUPLICATE_ORDINAL: 5,
  UNCLASSIFIABLE_DOCUMENT: 6,
} as const;

export type InvoiceSequenceExceptionKind = (typeof InvoiceSequenceExceptionKind)[keyof typeof InvoiceSequenceExceptionKind];

export const InvoiceSequenceExceptionKindValues: readonly InvoiceSequenceExceptionKind[] = Object.values(InvoiceSequenceExceptionKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InvoiceSequenceExceptionKindLabels: Record<InvoiceSequenceExceptionKind, string> = {
  [InvoiceSequenceExceptionKind.MISSING_COUNTER]: 'Missing Counter',
  [InvoiceSequenceExceptionKind.ORPHAN_COUNTER]: 'Orphan Counter',
  [InvoiceSequenceExceptionKind.MISSING_RANGE]: 'Missing Range',
  [InvoiceSequenceExceptionKind.OUT_OF_RANGE]: 'Out Of Range',
  [InvoiceSequenceExceptionKind.DUPLICATE_ORDINAL]: 'Duplicate Ordinal',
  [InvoiceSequenceExceptionKind.UNCLASSIFIABLE_DOCUMENT]: 'Unclassifiable Document',
};

export function isInvoiceSequenceExceptionKind(value: unknown): value is InvoiceSequenceExceptionKind {
  return (InvoiceSequenceExceptionKindValues as readonly unknown[]).includes(value);
}
