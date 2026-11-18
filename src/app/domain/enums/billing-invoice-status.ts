// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/BillingInvoiceStatus.php  (backed by int)

export const BillingInvoiceStatus = {
  PENDING: 1,
  PAID: 2,
  VOID: 3,
  FAILED: 4,
} as const;

export type BillingInvoiceStatus = (typeof BillingInvoiceStatus)[keyof typeof BillingInvoiceStatus];

export const BillingInvoiceStatusValues: readonly BillingInvoiceStatus[] = Object.values(BillingInvoiceStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BillingInvoiceStatusLabels: Record<BillingInvoiceStatus, string> = {
  [BillingInvoiceStatus.PENDING]: 'Pending',
  [BillingInvoiceStatus.PAID]: 'Paid',
  [BillingInvoiceStatus.VOID]: 'Void',
  [BillingInvoiceStatus.FAILED]: 'Failed',
};

export function isBillingInvoiceStatus(value: unknown): value is BillingInvoiceStatus {
  return (BillingInvoiceStatusValues as readonly unknown[]).includes(value);
}
