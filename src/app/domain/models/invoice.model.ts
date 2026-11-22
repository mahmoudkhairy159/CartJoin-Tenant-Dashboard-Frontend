import { InvoiceNumberingReset } from '@domain/enums/invoice-numbering-reset';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';

/**
 * Invoices, the credit notes that reverse them, and the settings that shape
 * both.
 *
 * **Every amount is a decimal string.** Nothing here is summed client-side.
 *
 * The store's control over an invoice is narrow: it can read one, cancel one
 * while it is still draft or issued, and download the PDF. Issuing happens as a
 * consequence of checkout, and crediting as a consequence of a refund.
 */

export interface InvoiceItem {
  id: number;
  order_item_id: number | null;
  product_id: number | null;
  vendor_id: number | null;
  sku: string | null;
  name: string | null;
  quantity: number;
  unit_price: string;
  line_subtotal: string;
  discount_amount: string;
  tax_amount: string;
  line_total: string;
  tax_rate: string;
}

/**
 * One order covered by the invoice.
 *
 * An invoice covers **one or more** orders: a multi-vendor cart is split into
 * an order per vendor but billed once, so this is a list rather than a single
 * reference.
 */
export interface InvoiceOrderSummary {
  id: number;
  order_number: string | null;
  status: OrderStatus | null;
  status_label: string | null;
  shipping_status: ShippingStatus | null;
  subtotal: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
}

export interface Invoice {
  id: number;
  tenant_id: number;
  /**
   * Null while the invoice is a **draft** — numbering happens at issuance, so
   * an unsent draft has no number and no PDF. Render the draft state instead.
   */
  invoice_number: string | null;
  series: InvoiceSeries | string | null;
  /** Polymorphic owner; in practice the order group this bills. */
  invoiceable_type: string | null;
  invoiceable_id: number | null;
  user_id: number | null;
  user_name?: string | null;
  currency_id: number | null;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
  /** What has actually been settled against the invoice. Server-computed. */
  amount_paid?: string | null;
  /** What has been reversed by credit notes. Server-computed. */
  amount_credited?: string | null;
  /** The outstanding balance. Server-computed — never derived in the browser. */
  amount_due?: string | null;
  tax_rate: string;
  status: InvoiceStatus | null;
  document_status?: InvoiceStatus | null;
  status_label: string | null;
  /** Null while the invoice is a draft: it has not been issued yet. */
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  /** Set together with {@link cancelled_at} when the invoice was cancelled. */
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  /**
   * Whether the PDF has been generated. **The path is never serialized**, so
   * the only way to get the file is the download route — and asking for it too
   * early answers 202 with JSON rather than a file.
   */
  pdf_ready: boolean;
  created_at: string | null;

  // Show only.
  /** A frozen copy of who was billed, taken when the invoice was issued. */
  billing_snapshot?: Record<string, unknown> | null;
  /** A frozen copy of the store's own legal details at that moment. */
  issuer_snapshot?: Record<string, unknown> | null;
  items?: InvoiceItem[];
  orders?: InvoiceOrderSummary[];
  updated_at?: string | null;
}

/**
 * `InvoiceStatus::cancellableValues()` — an invoice can only be cancelled
 * while it is still a draft or freshly issued.
 *
 * Once it has been paid or credited it is part of the financial record, and the
 * service throws `InvalidInvoiceTransitionException`, which renders as a 422.
 */
export const CANCELLABLE_INVOICE_STATUSES: readonly InvoiceStatus[] = [
  InvoiceStatus.DRAFT,
  InvoiceStatus.ISSUED,
];

export function canCancelInvoice(status: InvoiceStatus | null): boolean {
  return status !== null && CANCELLABLE_INVOICE_STATUSES.includes(status);
}

/** `POST /invoices/{id}/cancel`. The reason is required. */
export interface InvoiceCancelPayload {
  reason: string;
}

export interface CreditNoteItem {
  id: number;
  invoice_item_id: number | null;
  refund_item_id: number | null;
  quantity: number;
  amount: string;
  tax_amount: string;
}

/**
 * A credit note reverses part or all of an invoice.
 *
 * **Read-only on this surface.** There is no create, update or delete route —
 * a credit note is a consequence of a refund, raised by the refund flow.
 */
export interface CreditNote {
  id: number;
  tenant_id: number;
  credit_note_number: string;
  invoice_id: number | null;
  invoice_number?: string | null;
  refund_id: number | null;
  /**
   * What raised the credit note: a `"refund"` or an `"order_cancellation"`.
   * `refund_id` is only populated for refunds, so a cancellation credit note
   * has no refund to link to.
   */
  source_type?: 'refund' | 'order_cancellation' | (string & {}) | null;
  /** The refund id for a `"refund"` source, the order id for a cancellation. */
  source_id?: number | null;
  /**
   * ⚠️ The current `BaseCreditNoteResource` serializes no `currency_id` — the
   * note shares its invoice's currency but the backend does not say which.
   * Optional here so the money pipe can append a code the moment the field
   * arrives, and stays silent rather than guessing before that.
   */
  currency_id?: number | null;
  subtotal: string;
  shipping_total?: string;
  tax_total: string;
  grand_total: string;
  issued_at: string | null;
  pdf_ready: boolean;
  created_at: string | null;
  /** Show only. */
  items?: CreditNoteItem[];
  updated_at?: string | null;
}

/** True when the credit note came from a customer refund rather than a cancelled order. */
export function isRefundCreditNote(note: CreditNote): boolean {
  return note.source_type === 'refund' || (note.source_type == null && note.refund_id != null);
}

/**
 * `GET /invoice-settings` — **not wrapped in a resource.** The controller hands
 * back the model, so this is its column set rather than a projection of it.
 *
 * One route, one key: `invoice-settings.manage` gates both the read and the
 * write, unlike the return policy where a `manage` key gates a read alone.
 */
export interface InvoiceSettings {
  id?: number;
  tenant_id?: number;
  /** Whether the store issues invoices at all. */
  is_enabled: boolean | 0 | 1;
  numbering_reset: InvoiceNumberingReset | null;
  active_numbering_reset?: InvoiceNumberingReset | null;
  active_numbering_policy_version?: number | null;
  numbering_reset_effective_on?: string | null;
  /** Days from issue to due. Null means no due date is set. */
  due_days: number | null;
  legal_name: string | null;
  tax_registration_number: string | null;
  /** Free-form; the backend validates only that it is an array. */
  billing_address: Record<string, unknown> | null;
  footer_terms: string | null;
  /** A storage path, not a URL. No upload route exists on this guard. */
  logo_path: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * `PUT /invoice-settings`. Every field is `sometimes`, so a partial update is
 * genuinely partial — unlike most forms on this surface.
 */
export interface InvoiceSettingsPayload {
  is_enabled?: boolean;
  numbering_reset?: InvoiceNumberingReset;
  due_days?: number | null;
  legal_name?: string | null;
  tax_registration_number?: string | null;
  billing_address?: Record<string, unknown> | null;
  footer_terms?: string | null;
  logo_path?: string | null;
}

/**
 * What `GET /invoices/{id}/pdf` answers when the file is not ready yet: a
 * **202 with JSON**, not a PDF.
 *
 * The caller asks for a blob either way, so the two are told apart by the
 * blob's MIME type rather than by the status code.
 */
export const PDF_PENDING_MIME = 'application/json';
