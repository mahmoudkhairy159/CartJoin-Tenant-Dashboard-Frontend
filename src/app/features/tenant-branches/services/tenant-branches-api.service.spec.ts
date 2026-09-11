import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantBranchesApiService } from './tenant-branches-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TenantBranchesApiService', () => {
  let service: TenantBranchesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantBranchesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Tenant/routes/tenant-api.php', () => {
    service.list().subscribe();
    expectOne('/tenant-branches', 'GET').flush(page());

    service.show(2).subscribe();
    expectOne('/tenant-branches/2', 'GET').flush(envelope(branch()));

    service.create(payload()).subscribe();
    expectOne('/tenant-branches', 'POST').flush(envelope(branch()));

    service.update(2, payload()).subscribe();
    expectOne('/tenant-branches/2', 'PUT').flush(envelope(branch()));

    service.destroy(2).subscribe();
    expectOne('/tenant-branches/2', 'DELETE').flush(envelope(null));
  });

  /**
   * The index reads paging and `search` only. `tenantId` is overwritten by the
   * controller; `createdBetween`, `createdBy` and `updatedBy` are accepted but
   * `TenantBranchFilter` implements no matching method, so sending them would
   * quietly return the unfiltered collection. And there is no sort parameter.
   */
  it('sends paging and search, and nothing the index cannot honour', () => {
    service.list({ page: 3, per_page: 25, search: 'downtown' }).subscribe();

    const request = expectOne('/tenant-branches', 'GET');
    const params = request.request.params;
    expect(params.get('page')).toBe('3');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('downtown');
    expect(params.has('tenantId')).toBe(false);
    expect(params.has('sortBy')).toBe(false);
    expect(params.has('createdBy')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  it('never sends tenant_id in a write payload', () => {
    service.create(payload()).subscribe();
    const create = expectOne('/tenant-branches', 'POST');
    expect(Object.keys(create.request.body as object)).not.toContain('tenant_id');
    create.flush(envelope(branch()));

    service.update(2, payload()).subscribe();
    const update = expectOne('/tenant-branches/2', 'PUT');
    expect(Object.keys(update.request.body as object)).not.toContain('tenant_id');
    update.flush(envelope(branch()));
  });

  it('fails loudly on toggle-is-active, which is not a route here', () => {
    expect(() => service.toggleActive()).toThrow();
  });

  it('exposes no export helper', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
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

function branch() {
  return {
    id: 2,
    tenant_id: 1,
    name: 'Downtown',
    slug: 'downtown',
    translations: [],
    address: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}

function payload() {
  return {
    en: { name: 'Downtown' },
    ar: { name: 'وسط البلد' },
    address: {
      en: { address: '12 Nile St' },
      ar: { address: '١٢ شارع النيل' },
      type: null,
      phone: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
      latitude: 30.04,
      longitude: 31.23,
    },
  };
}
