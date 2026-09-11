import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TaxesApiService } from './taxes-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TaxesApiService', () => {
  let service: TaxesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TaxesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Tax/routes/tenant-api.php', () => {
    service.listRecords().subscribe();
    expectOne('/taxes', 'GET').flush(page());

    service.show(2).subscribe();
    expectOne('/taxes/2', 'GET').flush(envelope(tax()));

    service.dropdown().subscribe();
    expectOne('/taxes/list-dropdown', 'GET').flush(page());

    service.createRecord(payload()).subscribe();
    expectOne('/taxes', 'POST').flush(envelope(tax()));

    service.updateRecord(2, payload()).subscribe();
    expectOne('/taxes/2', 'PUT').flush(envelope(tax()));

    service.toggleActive(2).subscribe();
    expectOne('/taxes/2/toggle-is-active', 'PATCH').flush(envelope(tax()));

    service.destroy(2).subscribe();
    expectOne('/taxes/2', 'DELETE').flush(envelope(null));
  });

  it('sends the country filter but never a tenant one', () => {
    service.listRecords({ search: 'vat', countryId: 64, isActive: 1 }).subscribe();

    const request = expectOne('/taxes', 'GET');
    expect(request.request.params.get('countryId')).toBe('64');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  it('never sends tenant_id in a write payload', () => {
    service.createRecord(payload()).subscribe();

    const request = expectOne('/taxes', 'POST');
    expect(Object.keys(request.request.body as object)).not.toContain('tenant_id');
    request.flush(envelope(tax()));
  });

  /** The rate is a decimal string; never parsed, never re-formatted. */
  it('sends the rate exactly as typed', () => {
    service.createRecord({ ...payload(), rate: '14.00' }).subscribe();

    const request = expectOne('/taxes', 'POST');
    expect((request.request.body as Record<string, unknown>)['rate']).toBe('14.00');
    request.flush(envelope(tax()));
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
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

function tax() {
  return {
    id: 2,
    tenant_id: 1,
    country_id: 64,
    country_name: 'Egypt',
    code: 'VAT',
    name: 'VAT',
    rate: '14.00',
    is_active: 1,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}

function payload() {
  return {
    country_id: 64,
    code: 'VAT',
    rate: '14.00',
    is_active: 1 as const,
    en: { name: 'VAT' },
    ar: { name: 'ضريبة القيمة المضافة' },
  };
}
