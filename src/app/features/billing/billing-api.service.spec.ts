import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { BillingApiService } from './billing-api.service';
describe('BillingApiService contract', () => {
  let api: BillingApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(BillingApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('confirms the reviewed quote with the same replay key and no tenant in the body', () => {
    api.confirm('quote-reference', 'stable-request-key').subscribe();
    const r = http.expectOne(apiUrl('/subscription/changes'));
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({
      quote_id: 'quote-reference',
      idempotency_key: 'stable-request-key',
    });
    r.flush({ data: { invoice_id: 19 }, success: true, statusCode: 200 });
  });
  it('schedules cancellation without suspending the tenant identity', () => {
    api.cancel(true).subscribe();
    const r = http.expectOne(apiUrl('/subscription/cancellation'));
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ cancel_at_period_end: true });
    r.flush({ data: null, success: true, statusCode: 200 });
  });
  it('uses paginated platform invoices separately from buyer invoices', () => {
    api.invoices(2).subscribe((result) => {
      expect(result?.items).toEqual([{ id: 19, number: 'CJ-SUB-DEMO' }]);
      expect(result?.pagination.last_page).toBe(2);
    });
    const r = http.expectOne(
      (x) => x.url === apiUrl('/subscription/invoices') && x.params.get('page') === '2',
    );
    expect(r.request.method).toBe('GET');
    r.flush({
      data: {
        data: [{ id: 19, number: 'CJ-SUB-DEMO' }],
        pagination: { total: 21, current_page: 2, last_page: 2, per_page: 20 },
      },
      success: true,
      statusCode: 200,
    });
  });
  it('records an explicit simulation outcome with replay evidence', () => {
    api.testPayment(19, false, 'test-event-stable').subscribe();
    const r = http.expectOne(apiUrl('/subscription/invoices/19/test-payment'));
    expect(r.request.body).toEqual({ succeeded: false, event_id: 'test-event-stable' });
    r.flush({ data: null, success: true, statusCode: 200 });
  });
  it('can withdraw a scheduled package change without changing the current contract', () => {
    api.cancelChange().subscribe();
    const r = http.expectOne(apiUrl('/subscription/changes/scheduled'));
    expect(r.request.method).toBe('DELETE');
    r.flush({ data: null, success: true, statusCode: 200 });
  });
});
