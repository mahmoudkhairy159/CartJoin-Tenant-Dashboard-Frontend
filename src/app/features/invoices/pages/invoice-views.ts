import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceSeriesValues } from '@domain/enums/invoice-series';
import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import {
  CreditNote,
  CreditNoteItem,
  Invoice,
  InvoiceItem,
  InvoiceOrderSummary,
  isRefundCreditNote,
} from '@domain/models/invoice.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formatMoney } from '@shared/pipes/money.pipe';
import { statusTone } from '@shared/utils/status-tone';

const invoiceDocumentTitles: Readonly<Record<InvoiceStatus, string>> = {
  [InvoiceStatus.DRAFT]: 'invoices.document.draft',
  [InvoiceStatus.ISSUED]: 'invoices.document.unpaid',
  [InvoiceStatus.PAID]: 'invoices.document.paid',
  [InvoiceStatus.PARTIALLY_PAID]: 'invoices.document.partiallyPaid',
  [InvoiceStatus.CANCELLED]: 'invoices.document.cancelled',
  [InvoiceStatus.CREDITED]: 'invoices.document.credited',
  [InvoiceStatus.PARTIALLY_CREDITED]: 'invoices.document.partiallyCredited',
};

export function invoiceDocumentTitleKey(status: InvoiceStatus | null | undefined): string {
  return status ? (invoiceDocumentTitles[status] ?? 'invoices.document.invoice') : 'invoices.document.invoice';
}

export function invoiceColumns(
  i18n: I18nService,
  locale: string,
  /** Row → currency code; the payload carries only `currency_id`. */
  currency: (row: Invoice) => string | undefined = () => undefined,
): readonly DataTableColumn<Invoice>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'invoice' as const, id: row.id }),
    },
    {
      // Self-referencing, as on the admin surface: the table wraps the cell in
      // exactly one `app-entity-link`, so the number is the click target
      // without the template hand-rolling a second anchor next to the
      // already-clickable row.
      reference: (row) => ({ type: 'invoice' as const, id: row.id }),
      key: 'invoice_number',
      header: i18n.instant('invoices.columns.number'),
    },
    { key: 'status', header: i18n.instant('invoices.columns.status') },
    {
      key: 'grand_total',
      header: i18n.instant('invoices.columns.total'),
      align: 'end',
      cell: (row) => formatMoney(row.grand_total, locale, currency(row), dash),
    },
    {
      key: 'issued_at',
      header: i18n.instant('invoices.columns.issuedAt'),
      cell: (row) => formatBackendUtcDateTime(row.issued_at, locale, 'mediumDate', dash),
    },
    {
      key: 'due_at',
      header: i18n.instant('invoices.columns.dueAt'),
      cell: (row) => formatBackendUtcDateTime(row.due_at, locale, 'mediumDate', dash),
    },
    { key: 'pdf_ready', header: i18n.instant('invoices.columns.pdf') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * The lines of one invoice, for `app-data-table`.
 *
 * Money stays the decimal string the API sent — `formatMoney` only groups
 * digits for display and nothing here is summed client-side.
 *
 * Nothing here links to the catalog, for the same reason an order line does
 * not: the row is a **snapshot taken at issue time** — `invoice_items` carries
 * its own `name`, `sku` and prices, denormalized from the product, and its
 * `product_id` is `nullOnDelete`. The product may since have been renamed,
 * repriced or removed, so a link could show something other than what was
 * billed. An invoice is a financial record; the line must read as it was
 * issued.
 */
export function invoiceItemColumns(
  i18n: I18nService,
  locale: string,
  /** Every line of one invoice shares that invoice's currency. */
  currency?: string | null,
): readonly DataTableColumn<InvoiceItem>[] {
  const dash = i18n.instant('invoices.emptyValue');
  const money = (value: string | null | undefined) => formatMoney(value, locale, currency, dash);

  return [
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'name',
      header: i18n.instant('invoices.items.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'sku', header: i18n.instant('invoices.items.sku'), cell: (row) => row.sku ?? dash },
    { key: 'quantity', header: i18n.instant('invoices.items.quantity'), align: 'end' },
    {
      key: 'unit_price',
      header: i18n.instant('invoices.items.unitPrice'),
      align: 'end',
      cell: (row) => money(row.unit_price),
    },
    {
      key: 'tax_amount',
      header: i18n.instant('invoices.items.tax'),
      align: 'end',
      cell: (row) => money(row.tax_amount),
    },
    {
      key: 'line_total',
      header: i18n.instant('invoices.items.lineTotal'),
      align: 'end',
      cell: (row) => money(row.line_total),
    },
  ];
}

/**
 * The orders one invoice covers. A multi-vendor cart is split per vendor but
 * billed once, so this is a list rather than a single reference.
 */
export function invoiceOrderColumns(
  i18n: I18nService,
  locale: string,
  /** Every order on one invoice shares that invoice's currency. */
  currency?: string | null,
): readonly DataTableColumn<InvoiceOrderSummary>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      reference: (row) => ({ type: 'order' as const, id: row.id }),
      key: 'order_number',
      header: i18n.instant('invoices.orders.number'),
      cell: (row) => row.order_number ?? `#${row.id}`,
    },
    {
      key: 'status',
      header: i18n.instant('invoices.orders.status'),
      cell: (row) => row.status_label ?? dash,
    },
    {
      key: 'grand_total',
      header: i18n.instant('invoices.orders.total'),
      align: 'end',
      cell: (row) => formatMoney(row.grand_total, locale, currency, dash),
    },
  ];
}

export function invoiceFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('invoices.filters.status'),
      options: InvoiceStatusValues.map((value) => ({
        label: i18n.instant(`invoices.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'series',
      label: i18n.instant('invoices.filters.series'),
      options: InvoiceSeriesValues.map((value) => ({
        label: i18n.instant(`invoices.series.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Paid is settled. Cancelled is void. The two credited states are adjustments
 * rather than problems, and partially-paid is the one that still wants chasing.
 */
export function invoiceStatusVariant(status: InvoiceStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [InvoiceStatus.PAID],
    pending: [InvoiceStatus.PARTIALLY_PAID],
    negative: [InvoiceStatus.CANCELLED],
    inactive: [InvoiceStatus.CREDITED, InvoiceStatus.PARTIALLY_CREDITED],
    neutral: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED],
  });
}

export function invoiceStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    InvoiceStatusValues.map((value) => [value, i18n.instant(`invoices.statuses.${value}`)]),
  );
}

export function pdfLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('invoices.pdf.ready'),
    false: i18n.instant('invoices.pdf.pending'),
  };
}

export function creditNoteColumns(
  i18n: I18nService,
  locale: string,
  /** Row → currency code; the payload carries only `currency_id`. */
  currency: (row: CreditNote) => string | undefined = () => undefined,
): readonly DataTableColumn<CreditNote>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    { key: 'credit_note_number', header: i18n.instant('creditNotes.columns.number') },
    {
      // The note itself is linked from the row actions; the invoice it
      // reverses is the inline reference column, since it is the document
      // the note corrects.
      reference: (row) => ({ type: 'invoice' as const, id: row.invoice_id }),
      key: 'invoice_id',
      header: i18n.instant('creditNotes.columns.invoice'),
      cell: (row) => (row.invoice_id ? (row.invoice_number || `#${row.invoice_id}`) : dash),
    },
    {
      key: 'source',
      header: i18n.instant('creditNotes.columns.source'),
    },
    {
      key: 'grand_total',
      header: i18n.instant('creditNotes.columns.total'),
      align: 'end',
      cell: (row) => formatMoney(row.grand_total, locale, currency(row), dash),
    },
    {
      key: 'issued_at',
      header: i18n.instant('creditNotes.columns.issuedAt'),
      cell: (row) => formatBackendUtcDateTime(row.issued_at, locale, 'mediumDate', dash),
    },
    { key: 'pdf_ready', header: i18n.instant('creditNotes.columns.pdf') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * Where a credit note came from: a **refund** or an **order cancellation**.
 * The label is translatable; the template links the source when it has an id —
 * the refund for a refund-sourced note, the order for a cancellation.
 */
export function creditNoteSourceLabel(note: CreditNote, i18n: I18nService): string {
  if (isRefundCreditNote(note)) {
    return i18n.instant('creditNotes.source.refund');
  }
  if (note.source_type === 'order_cancellation') {
    return i18n.instant('creditNotes.source.orderCancellation');
  }
  return i18n.instant('invoices.emptyValue');
}

/**
 * The lines of one credit note, for `app-data-table` on the detail page.
 *
 * A line is a snapshot reference into the invoice's own items —
 * `invoice_item_id` / `refund_item_id` — with no product name of its own, so
 * the columns are the counts and money only. Every amount stays the decimal
 * string the API sent and shares the note's (or its invoice's) currency.
 */
export function creditNoteItemColumns(
  i18n: I18nService,
  locale: string,
  /** Every line of one note shares the note's currency. */
  currency: () => string | undefined = () => undefined,
): readonly DataTableColumn<CreditNoteItem>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      key: 'quantity',
      header: i18n.instant('creditNotes.items.quantity'),
      align: 'end',
    },
    {
      key: 'amount',
      header: i18n.instant('creditNotes.items.amount'),
      align: 'end',
      cell: (row) => formatMoney(row.amount, locale, currency(), dash),
    },
    {
      key: 'tax_amount',
      header: i18n.instant('creditNotes.items.tax'),
      align: 'end',
      cell: (row) => formatMoney(row.tax_amount, locale, currency(), dash),
    },
  ];
}

/**
 * The money rows of an invoice, in the order they build to the total.
 *
 * Every value is the string the API sent; zero rows are dropped so an invoice
 * without a discount does not show an empty discount line. `amount_paid`,
 * `amount_credited` and `amount_due` are **server-computed figures rendered
 * verbatim** — a partially paid invoice shows its real due, a cancelled one
 * its credited balance — and are never derived in the browser. When the
 * backend copy serving the request predates the fields, the money pipe renders
 * its placeholder rather than a guessed number.
 */
export function invoiceTotalRows(
  invoice: Invoice,
): readonly { labelKey: string; value: string | null | undefined; emphasis?: boolean }[] {
  const rows: { labelKey: string; value: string | null | undefined; emphasis?: boolean }[] = [
    { labelKey: 'invoices.totals.subtotal', value: invoice.subtotal },
  ];

  for (const [labelKey, value] of [
    ['invoices.totals.discount', invoice.discount_total],
    ['invoices.totals.tax', invoice.tax_total],
    ['invoices.totals.shipping', invoice.shipping_total],
  ] as const) {
    if (/[1-9]/.test(value ?? '')) {
      rows.push({ labelKey, value });
    }
  }

  rows.push({ labelKey: 'invoices.totals.grandTotal', value: invoice.grand_total, emphasis: true });
  if (/[1-9]/.test(invoice.amount_paid ?? '')) {
    rows.push({ labelKey: 'invoices.totals.paidAmount', value: invoice.amount_paid });
  }
  if (/[1-9]/.test(invoice.amount_credited ?? '')) {
    rows.push({ labelKey: 'invoices.totals.creditedAmount', value: invoice.amount_credited });
  }
  rows.push({ labelKey: 'invoices.totals.dueAmount', value: invoice.amount_due, emphasis: true });
  return rows;
}
