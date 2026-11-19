import { InvoiceSeries, InvoiceSeriesValues } from '@domain/enums/invoice-series';
import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * Both indexes forward the whole query string into their filter classes.
 *
 * `userId` on invoices and `invoiceId` on credit notes are relationship-scope
 * keys, used when the list is embedded on a customer or invoice page rather
 * than picked from a toolbar.
 *
 * **Nothing is sortable** on either.
 */

export interface InvoiceFilters {
  status: InvoiceStatus;
  series: InvoiceSeries;
  /** Relationship-scope key; no toolbar control. */
  userId: number;
}

export const INVOICE_FILTER_SPEC: FilterSpec<InvoiceFilters> = {
  status: intEnumQueryValue(InvoiceStatusValues),
  series: enumQueryValue(InvoiceSeriesValues),
  userId: positiveIntegerQueryValue,
};

export type InvoicePageQuery = ListQuery<InvoiceFilters>;

export interface CreditNoteFilters {
  orderId: number;
  refundId: number;
  /** Relationship-scope key; no toolbar control. */
  invoiceId: number;
}

export const CREDIT_NOTE_FILTER_SPEC: FilterSpec<CreditNoteFilters> = {
  orderId: positiveIntegerQueryValue,
  refundId: positiveIntegerQueryValue,
  invoiceId: positiveIntegerQueryValue,
};

export type CreditNotePageQuery = ListQuery<CreditNoteFilters>;
