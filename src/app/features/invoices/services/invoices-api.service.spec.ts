import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { InvoiceStatus } from '@domain/enums/invoice-status';
import { canCancelInvoice } from '@domain/models/invoice.model';
import { InvoicesApiService, PdfResult } from './invoices-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('InvoicesApiService', () => {
  let service: InvoicesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InvoicesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the three resource paths', () => {
    service.listInvoices().subscribe();
    expectOne('/invoices', 'GET').flush(page());

    service.listCreditNotes().subscribe();
    expectOne('/credit-notes', 'GET').flush(page());

    service.settings().subscribe();
    expectOne('/invoice-settings', 'GET').flush(envelope(settings()));
  });

  it('cancels on its own route with a required reason', () => {
    service.cancelInvoice(5, { reason: 'Issued in error' }).subscribe();

    const body = expectOne('/invoices/5/cancel', 'POST').request.body as Record<string, unknown>;
    expect(body).toEqual({ reason: 'Issued in error' });
  });

  /**
   * The PDF route answers a file when it exists and **202 with JSON** when it
   * does not. Both arrive as a blob, so the MIME type is what tells them apart.
   */
  it('reports a ready PDF as ready', () => {
    let result: PdfResult | undefined;
    service.invoicePdf(5).subscribe((value) => (result = value));

    const request = expectOne('/invoices/5/pdf', 'GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

    expect(result?.ready).toBe(true);
  });

  it('reports a JSON body from the PDF route as not ready', () => {
    let result: PdfResult | undefined;
    service.invoicePdf(5).subscribe((value) => (result = value));

    expectOne('/invoices/5/pdf', 'GET').flush(
      new Blob(['{"status":"pending"}'], { type: 'application/json' }),
    );

    expect(result?.ready).toBe(false);
  });

  it('applies the same rule to a credit note PDF', () => {
    let result: PdfResult | undefined;
    service.creditNotePdf(8).subscribe((value) => (result = value));

    expectOne('/credit-notes/8/pdf', 'GET').flush(
      new Blob(['{"status":"pending"}'], { type: 'application/json' }),
    );

    expect(result?.ready).toBe(false);
  });

  /** A GET that starts a job, and carries the list filters but no paging. */
  it('exports with the list filters and no paging', () => {
    service.startInvoiceExport({ status: InvoiceStatus.ISSUED, page: 3, per_page: 50 }).subscribe();

    const params = expectOne('/invoices/export', 'GET').request.params;
    expect(params.get('status')).toBe(String(InvoiceStatus.ISSUED));
    expect(params.has('page')).toBe(false);
    expect(params.has('per_page')).toBe(false);
  });

  it('sends only the whitelisted filters and never a tenant', () => {
    service.listInvoices({ status: InvoiceStatus.PAID, userId: 5 }).subscribe();

    const request = expectOne('/invoices', 'GET');
    expect(request.request.params.get('status')).toBe(String(InvoiceStatus.PAID));
    expect(request.request.params.get('userId')).toBe('5');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** Every field is `sometimes`, so an omitted key leaves the stored value. */
  it('sends a partial settings payload as given', () => {
    service.updateSettings({ due_days: 30 }).subscribe();

    const body = expectOne('/invoice-settings', 'PUT').request.body as Record<string, unknown>;
    expect(body).toEqual({ due_days: 30 });
    expect(Object.keys(body)).not.toContain('billing_address');
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** `InvoiceStatus::cancellableValues()` — only draft and issued. */
describe('invoice cancellation guard', () => {
  it('allows cancelling a draft or issued invoice', () => {
    expect(canCancelInvoice(InvoiceStatus.DRAFT)).toBe(true);
    expect(canCancelInvoice(InvoiceStatus.ISSUED)).toBe(true);
  });

  it('refuses once the invoice is part of the financial record', () => {
    expect(canCancelInvoice(InvoiceStatus.PAID)).toBe(false);
    expect(canCancelInvoice(InvoiceStatus.PARTIALLY_PAID)).toBe(false);
    expect(canCancelInvoice(InvoiceStatus.CREDITED)).toBe(false);
    expect(canCancelInvoice(InvoiceStatus.PARTIALLY_CREDITED)).toBe(false);
    expect(canCancelInvoice(InvoiceStatus.CANCELLED)).toBe(false);
    expect(canCancelInvoice(null)).toBe(false);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1, from: null, to: null },
  });
}

function settings() {
  return {
    id: 1,
    tenant_id: 1,
    is_enabled: true,
    numbering_reset: 1,
    due_days: null,
    legal_name: null,
    tax_registration_number: null,
    billing_address: null,
    footer_terms: null,
    logo_path: null,
  };
}
