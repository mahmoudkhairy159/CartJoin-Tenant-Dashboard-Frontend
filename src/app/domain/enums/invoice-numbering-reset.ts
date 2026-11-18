// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Invoice/App/Enums/InvoiceNumberingReset.php  (backed by int)

export const InvoiceNumberingReset = {
  NEVER: 1,
  YEARLY: 2,
  MONTHLY: 3,
} as const;

export type InvoiceNumberingReset = (typeof InvoiceNumberingReset)[keyof typeof InvoiceNumberingReset];

export const InvoiceNumberingResetValues: readonly InvoiceNumberingReset[] = Object.values(InvoiceNumberingReset);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const InvoiceNumberingResetLabels: Record<InvoiceNumberingReset, string> = {
  [InvoiceNumberingReset.NEVER]: 'Never',
  [InvoiceNumberingReset.YEARLY]: 'Yearly',
  [InvoiceNumberingReset.MONTHLY]: 'Monthly',
};

export function isInvoiceNumberingReset(value: unknown): value is InvoiceNumberingReset {
  return (InvoiceNumberingResetValues as readonly unknown[]).includes(value);
}
