import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import {
  CreditNote,
  Invoice,
  InvoiceCancelPayload,
  InvoiceSettings,
  InvoiceSettingsPayload,
  PDF_PENDING_MIME,
} from '@domain/models/invoice.model';

export interface InvoiceWriteOptions {
  context?: HttpContext;
}

export interface InvoiceListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: InvoiceStatus;
  series?: InvoiceSeries;
  userId?: number;
}

export interface CreditNoteListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  invoiceId?: number;
  orderId?: number;
  refundId?: number;
}

/** What a PDF request came back with: the file, or word that it is not ready. */
export type PdfResult = { ready: true; blob: Blob } | { ready: false };

/**
 * Invoices, credit notes and invoice settings, from
 * `Modules/Invoice/routes/tenant-api.php`.
 *
 * The store's control is narrow by design. An invoice is issued as a
 * consequence of checkout and credited as a consequence of a refund; what this
 * dashboard can do is read one, cancel one while it is still cancellable, and
 * fetch the PDF.
 *
 * **Credit notes are entirely read-only** — index, show, and a PDF.
 */
@Injectable({ providedIn: 'root' })
export class InvoicesApiService {
  private readonly api = inject(ApiClient);

  private readonly invoicesPath = 'invoices';
  private readonly creditNotesPath = 'credit-notes';
  private readonly settingsPath = 'invoice-settings';

  // ------------------------------------------------------------------
  // Invoices
  // ------------------------------------------------------------------

  listInvoices(query: InvoiceListQuery = {}): Observable<Paginated<Invoice> | undefined> {
    return this.api.get<Paginated<Invoice>>(this.invoicesPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        series: query.series,
        userId: query.userId,
      }),
    });
  }

  /** Loads `items` and `orders`; the index carries neither. */
  showInvoice(id: number, options?: InvoiceWriteOptions): Observable<Invoice | undefined> {
    return this.api.get<Invoice>(`${this.invoicesPath}/${id}`, options);
  }

  /**
   * Cancels the invoice.
   *
   * Only possible while it is **draft or issued**: once paid or credited it is
   * part of the financial record, and the service throws
   * `InvalidInvoiceTransitionException`, which renders as a 422.
   */
  cancelInvoice(
    id: number,
    payload: InvoiceCancelPayload,
    options: InvoiceWriteOptions = {},
  ): Observable<Invoice | undefined> {
    return this.api.post<Invoice>(`${this.invoicesPath}/${id}/cancel`, payload, options);
  }

  /**
   * The invoice PDF.
   *
   * ⚠️ **Two shapes from one route.** When the file exists the route streams a
   * PDF; when it has not been generated yet it answers **202 with JSON**. The
   * request asks for a blob either way, so the two are told apart by the
   * blob's MIME type — a `application/json` body means "not ready".
   *
   * It must be fetched rather than linked: the bearer token comes from an
   * interceptor, so a browser tab pointed at the URL would 401.
   */
  invoicePdf(id: number): Observable<PdfResult> {
    return this.api
      .getBlob(`${this.invoicesPath}/${id}/pdf`)
      .pipe(map((blob) => toPdfResult(blob)));
  }

  /**
   * ⚠️ **Starts a real job, but nothing here can collect the result.**
   *
   * `ExportInvoicesJob` is dispatched onto the `exports` queue — unlike the
   * order export, which only logs — and the route answers `{ tracking_id }`.
   * But there are **no status or download routes** to follow that id with, so
   * the dashboard cannot tell the operator when the file is ready or hand it
   * over.
   *
   * Left callable rather than throwing, because the job does real work and a
   * store may collect the output elsewhere. The screen says plainly that the
   * file will not appear here.
   */
  startInvoiceExport(
    query: InvoiceListQuery = {},
    options: InvoiceWriteOptions = {},
  ): Observable<{ tracking_id: string } | undefined> {
    return this.api.get<{ tracking_id: string }>(`${this.invoicesPath}/export`, {
      ...options,
      params: toQueryParams({
        search: query.search,
        status: query.status,
        series: query.series,
        userId: query.userId,
      }),
    });
  }

  // ------------------------------------------------------------------
  // Credit notes — read-only
  // ------------------------------------------------------------------

  listCreditNotes(query: CreditNoteListQuery = {}): Observable<Paginated<CreditNote> | undefined> {
    return this.api.get<Paginated<CreditNote>>(this.creditNotesPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        invoiceId: query.invoiceId,
        orderId: query.orderId,
        refundId: query.refundId,
      }),
    });
  }

  showCreditNote(id: number): Observable<CreditNote | undefined> {
    return this.api.get<CreditNote>(`${this.creditNotesPath}/${id}`);
  }

  /** Same two-shapes behaviour as the invoice PDF. */
  creditNotePdf(id: number): Observable<PdfResult> {
    return this.api
      .getBlob(`${this.creditNotesPath}/${id}/pdf`)
      .pipe(map((blob) => toPdfResult(blob)));
  }

  // ------------------------------------------------------------------
  // Settings — one key gates both halves
  // ------------------------------------------------------------------

  /** The controller creates a default row if none exists, so this never 404s. */
  settings(): Observable<InvoiceSettings | undefined> {
    return this.api.get<InvoiceSettings>(this.settingsPath);
  }

  /** Every field is `sometimes`, so a partial payload really is partial. */
  updateSettings(
    payload: InvoiceSettingsPayload,
    options: InvoiceWriteOptions = {},
  ): Observable<InvoiceSettings | undefined> {
    return this.api.put<InvoiceSettings>(this.settingsPath, payload, options);
  }
}

/**
 * A JSON body from a PDF route means the file is still being generated — the
 * route answers 202 with `{ status: 'pending' }` rather than a document.
 */
function toPdfResult(blob: Blob): PdfResult {
  return blob.type.includes(PDF_PENDING_MIME) ? { ready: false } : { ready: true, blob };
}
