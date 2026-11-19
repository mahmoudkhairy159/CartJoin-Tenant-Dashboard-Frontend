import { Pagination } from '@core/models/paginated.model';
import { InvoiceNumberingReset } from '@domain/enums/invoice-numbering-reset';
import { InvoiceSeries } from '@domain/enums/invoice-series';

export interface InvoiceSequenceCohort {
  tenant_id: number;
  series: InvoiceSeries | string;
  period: string;
  last_number: number;
  expected_count: number;
  gap: boolean;
  audited_at?: string | null;
  numbering_reset?: InvoiceNumberingReset | null;
  policy_version?: number | null;
  exception_count?: number;
  counter_exists?: boolean;
}

export type InvoiceSequenceDocumentType = 'invoice' | 'credit_note';

export interface InvoiceSequenceException {
  id: number;
  tenant_id: number;
  series: string | null;
  period: string | null;
  kind: string;
  ordinal_from: number | null;
  ordinal_to: number | null;
  document_type: InvoiceSequenceDocumentType | null;
  document_id: number | null;
  document_number: string | null;
  audited_at: string | null;
}

export interface InvoiceSequenceExceptionPage {
  findings: {
    data: InvoiceSequenceException[];
    pagination: Pick<Pagination, 'total' | 'per_page' | 'current_page' | 'last_page'>;
  };
  audit_pending: boolean;
  audited_at: string | null;
}

export interface InvoiceSequenceDocument {
  tenant_id: number;
  series: string | null;
  period: string | null;
  document_type: InvoiceSequenceDocumentType;
  document_id: number;
  document_number: string;
  invoice_id?: number | null;
  audited_at: string | null;
  exceptions: InvoiceSequenceException[];
}

const sequenceSeriesLabels: Readonly<Record<InvoiceSeries, string>> = {
  [InvoiceSeries.STANDARD]: 'invoices.series.standard',
  [InvoiceSeries.CREDIT_NOTE]: 'invoices.series.credit_note',
  [InvoiceSeries.PROFORMA]: 'invoices.series.proforma',
};

export function invoiceSequenceSeriesLabel(series: string | null): string {
  return (series && sequenceSeriesLabels[series as InvoiceSeries]) || 'invoices.emptyValue';
}

export const INVOICE_SEQUENCE_EXCEPTION_LABELS: Readonly<Record<string, string>> = {
  missing_counter: 'invoices.sequences.kind.missingCounter',
  orphan_counter: 'invoices.sequences.kind.orphanCounter',
  missing_range: 'invoices.sequences.kind.missingRange',
  out_of_range: 'invoices.sequences.kind.outOfRange',
  duplicate_ordinal: 'invoices.sequences.kind.duplicateOrdinal',
  unclassifiable_document: 'invoices.sequences.kind.unclassifiableDocument',
};

export function invoiceSequenceRange(row: InvoiceSequenceException): string {
  if (row.ordinal_from === null) return '—';
  return row.ordinal_to === null || row.ordinal_from === row.ordinal_to
    ? String(row.ordinal_from)
    : `${row.ordinal_from}–${row.ordinal_to}`;
}
