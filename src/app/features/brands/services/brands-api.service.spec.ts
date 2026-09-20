import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { BrandsApiService } from './brands-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('BrandsApiService', () => {
  let service: BrandsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BrandsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Brand/routes/tenant-api.php', () => {
    service.listRecords().subscribe();
    expectOne('/brands', 'GET').flush(page());

    service.show(3).subscribe();
    expectOne('/brands/3', 'GET').flush(envelope(brand()));

    service.createRecord(payload()).subscribe();
    expectOne('/brands', 'POST').flush(envelope(brand()));

    service.updateRecord(3, payload()).subscribe();
    expectOne('/brands/3', 'PUT').flush(envelope(brand()));

    service.destroy(3).subscribe();
    expectOne('/brands/3', 'DELETE').flush(envelope(null));
  });

  /** The route file registers PATCH, not the PUT that tenants and vendors use. */
  it('toggles active with PATCH', () => {
    service.toggleActive(3).subscribe();

    const request = expectOne('/brands/3/toggle-is-active', 'PATCH');
    request.flush(envelope(brand()));
  });

  it('sends the scalar filters the backend implements, and no tenant scope', () => {
    service.listRecords({ search: 'acme', isActive: 1, websiteUrl: 'example.com' }).subscribe();

    const request = expectOne('/brands', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('acme');
    expect(params.get('isActive')).toBe('1');
    expect(params.get('websiteUrl')).toBe('example.com');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * `BrandFilter::dateRange()` returns the builder untouched for anything that
   * is not `count($dates) === 2`, so a comma-joined scalar would silently
   * filter nothing. It must go out as a real query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = expectOne('/brands', 'GET');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listRecords({ isActive: 1 }).subscribe();

    const request = expectOne('/brands', 'GET');
    expect(request.request.params.has('dateRange')).toBe(false);
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(page());
  });

  it('never sends tenant_id in a write payload', () => {
    service.createRecord(payload()).subscribe();

    const request = expectOne('/brands', 'POST');
    expect(Object.keys(request.request.body as object)).not.toContain('tenant_id');
    request.flush(envelope(brand()));
  });

  it('emits sort only for a column the index can order by', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    const sorted = expectOne('/brands', 'GET');
    expect(sorted.request.params.get('sortBy')).toBe('created_at');
    sorted.flush(page());

    service.listRecords({ sort: { field: 'name', direction: 'asc' } }).subscribe();
    const unsupported = expectOne('/brands', 'GET');
    expect(unsupported.request.params.has('sortBy')).toBe(false);
    unsupported.flush(page());
  });

  /**
   * The tenant route file registers only the apiResource and the toggle. No
   * dropdown, and no export — the platform-admin surface has both.
   */
  it('exposes neither a dropdown nor an export', () => {
    expect((service as unknown as Record<string, unknown>)['dropdown']).toBeUndefined();
    expect((service as unknown as Record<string, unknown>)['exportFile']).toBeUndefined();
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

function brand() {
  return {
    id: 3,
    tenant_id: 1,
    name: 'Acme',
    slug: 'acme',
    website_url: null,
    sort_order: null,
    is_active: 1,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}

function payload() {
  return {
    en: { name: 'Acme', description: null },
    ar: { name: 'أكمي', description: null },
    website_url: null,
    sort_order: null,
    is_active: 1 as const,
  };
}
