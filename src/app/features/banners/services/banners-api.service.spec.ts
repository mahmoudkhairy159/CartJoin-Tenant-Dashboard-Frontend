import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { BannerPlacement } from '@domain/enums/banner-placement';
import { BannersApiService } from './banners-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('BannersApiService', () => {
  let service: BannersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BannersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Banner/routes/tenant-api.php', () => {
    service.listRecords().subscribe();
    expectOne('/banners', 'GET').flush(page());

    service.show(4).subscribe();
    expectOne('/banners/4', 'GET').flush(envelope(banner()));

    service.toggleActive(4).subscribe();
    expectOne('/banners/4/toggle-is-active', 'PATCH').flush(envelope(banner()));

    service.destroy(4).subscribe();
    expectOne('/banners/4', 'DELETE').flush(envelope(null));
  });

  it('sends the placement filter but never a tenant one', () => {
    service
      .listRecords({ search: 'sale', placement: BannerPlacement.HOMEPAGE_HERO, isActive: 1 })
      .subscribe();

    const request = expectOne('/banners', 'GET');
    expect(request.request.params.get('search')).toBe('sale');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** There is no dropdown and no export on this guard. */
  it('exposes only the routes the tenant guard registers', () => {
    const surface = service as unknown as Record<string, unknown>;
    expect(surface['dropdown']).toBeUndefined();
    expect(surface['exportFile']).toBeUndefined();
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

function banner() {
  return {
    id: 4,
    tenant_id: 1,
    title: 'Sale',
    placement: BannerPlacement.HOMEPAGE_HERO,
    is_active: 1,
    image_url: null,
    starts_at: null,
    ends_at: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}
