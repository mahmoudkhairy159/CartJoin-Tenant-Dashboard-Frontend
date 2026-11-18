// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/InvoiceSeries.php  (backed by string)

export const InvoiceSeries = {
  STANDARD: 'standard',
  CREDIT_NOTE: 'credit_note',
  PROFORMA: 'proforma',
} as const;

export type InvoiceSeries = (typeof InvoiceSeries)[keyof typeof InvoiceSeries];

export const InvoiceSeriesValues: readonly InvoiceSeries[] = Object.values(InvoiceSeries);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InvoiceSeriesLabels: Record<InvoiceSeries, string> = {
  [InvoiceSeries.STANDARD]: 'Standard',
  [InvoiceSeries.CREDIT_NOTE]: 'Credit Note',
  [InvoiceSeries.PROFORMA]: 'Proforma',
};

export function isInvoiceSeries(value: unknown): value is InvoiceSeries {
  return (InvoiceSeriesValues as readonly unknown[]).includes(value);
}
