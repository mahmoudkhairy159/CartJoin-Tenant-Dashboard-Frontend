import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceSeriesValues } from '@domain/enums/invoice-series';
import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import { CreditNote, Invoice } from '@domain/models/invoice.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function invoiceColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Invoice>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'invoice' as const, id: row.id }),
    },
    { key: 'invoice_number', header: i18n.instant('invoices.columns.number') },
    { key: 'status', header: i18n.instant('invoices.columns.status') },
    { key: 'grand_total', header: i18n.instant('invoices.columns.total'), align: 'end' },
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
      key: 'invoice_id',
      header: i18n.instant('creditNotes.columns.invoice'),
      cell: (row) => (row.invoice_id ? `#${row.invoice_id}` : dash),
    },
    { key: 'grand_total', header: i18n.instant('creditNotes.columns.total'), align: 'end' },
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
 * The money rows of an invoice, in the order they build to the total.
 *
 * Every value is the string the API sent; zero rows are dropped so an invoice
 * without a discount does not show an empty discount line. Closes with a
 * Due Amount row (soft-tinted by the template's `emphasis` styling): the
 * tenant guard serializes no `amount_paid` and no credit-note totals, so
 * settled (`paid_at` set / status `paid`) zeroes the due to the same DECIMAL
 * scale; anything else echoes `grand_total` verbatim — never arithmetic.
 */
export function invoiceTotalRows(
  invoice: Invoice,
): readonly { labelKey: string; value: string; emphasis?: boolean }[] {
  const rows: { labelKey: string; value: string; emphasis?: boolean }[] = [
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
  rows.push({
    labelKey: 'invoices.totals.dueAmount',
    value: invoiceTotalDue(invoice),
    emphasis: true,
  });
  return rows;
}

/** `DECIMAL(x,2)` string → zeroed string of the same scale (`0.00`). */
function zeroedLike(value: string): string {
  const dot = value.indexOf('.');
  return dot === -1 ? '0' : `0.${'0'.repeat(value.length - dot - 1)}`;
}

/** Amount still owed: the full total, or zero once the invoice is settled. */
function invoiceTotalDue(invoice: Invoice): string {
  const settled = invoice.paid_at !== null || invoice.status === InvoiceStatus.PAID;
  return settled ? zeroedLike(invoice.grand_total) : invoice.grand_total;
}
