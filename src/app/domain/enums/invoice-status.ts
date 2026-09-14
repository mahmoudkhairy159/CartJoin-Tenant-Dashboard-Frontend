// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/InvoiceStatus.php  (backed by int)

export const InvoiceStatus = {
  DRAFT: 1,
  ISSUED: 2,
  PAID: 3,
  PARTIALLY_PAID: 4,
  CANCELLED: 5,
  CREDITED: 6,
  PARTIALLY_CREDITED: 7,
} as const;

export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const InvoiceStatusValues: readonly InvoiceStatus[] = Object.values(InvoiceStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InvoiceStatusLabels: Record<InvoiceStatus, string> = {
  [InvoiceStatus.DRAFT]: 'Draft',
  [InvoiceStatus.ISSUED]: 'Issued',
  [InvoiceStatus.PAID]: 'Paid',
  [InvoiceStatus.PARTIALLY_PAID]: 'Partially Paid',
  [InvoiceStatus.CANCELLED]: 'Cancelled',
  [InvoiceStatus.CREDITED]: 'Credited',
  [InvoiceStatus.PARTIALLY_CREDITED]: 'Partially Credited',
};

export function isInvoiceStatus(value: unknown): value is InvoiceStatus {
  return (InvoiceStatusValues as readonly unknown[]).includes(value);
}
