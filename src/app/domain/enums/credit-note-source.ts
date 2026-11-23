// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/CreditNoteSource.php  (backed by int)

export const CreditNoteSource = {
  REFUND: 1,
  ORDER_CANCELLATION: 2,
} as const;

export type CreditNoteSource = (typeof CreditNoteSource)[keyof typeof CreditNoteSource];

export const CreditNoteSourceValues: readonly CreditNoteSource[] = Object.values(CreditNoteSource);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CreditNoteSourceLabels: Record<CreditNoteSource, string> = {
  [CreditNoteSource.REFUND]: 'Refund',
  [CreditNoteSource.ORDER_CANCELLATION]: 'Order Cancellation',
};

export function isCreditNoteSource(value: unknown): value is CreditNoteSource {
  return (CreditNoteSourceValues as readonly unknown[]).includes(value);
}
