import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { SeoRedirectType } from '@domain/enums/seo-redirect-type';
import { isSelfRedirect, seoEntitySlug } from '@domain/models/seo.model';
import { SeoApiService } from './seo-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('SeoApiService', () => {
  let service: SeoApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SeoApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the three redirect filters, and no tenant scope', () => {
    service
      .listRedirects({ search: '/old', type: SeoRedirectType.MOVED_PERMANENTLY, isActive: 1 })
      .subscribe();

    const request = expectOne('/seo/redirects', 'GET');
    expect(request.request.params.get('search')).toBe('/old');
    expect(request.request.params.get('type')).toBe('301');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** `is_active` is a real boolean here, unlike the `0 | 1` used elsewhere. */
  it('sends a boolean is_active on a redirect', () => {
    service
      .createRedirect({
        from_path: '/old',
        to_path: '/new',
        type: SeoRedirectType.FOUND,
        is_active: true,
      })
      .subscribe();

    const body = expectOne('/seo/redirects', 'POST').request.body as Record<string, unknown>;
    expect(body['is_active']).toBe(true);
    expect(body['type']).toBe(SeoRedirectType.FOUND);
  });

  /**
   * The reason this spec exists. The meta route is keyed by the entity type's
   * **slug**; an unrecognised one is a 404, so the slug is never a literal.
   */
  it('addresses meta by the entity type slug, not its enum value', () => {
    service.showMeta(seoEntitySlug(SeoEntityType.CATEGORY), 42).subscribe();
    expectOne('/seo/meta/category/42', 'GET').flush(
      envelope({ entity_type: 'category', entity_id: 42, override_id: null }),
    );

    service.updateMeta(seoEntitySlug(SeoEntityType.PAGE), 7, { noindex: true }).subscribe();
    const update = expectOne('/seo/meta/page/7', 'PUT');
    expect((update.request.body as Record<string, unknown>)['noindex']).toBe(true);
  });

  it('searches for eligible records by entity type', () => {
    service.listMetaEntities('page', { search: 'about', per_page: 100 }).subscribe();

    const request = expectOne('/seo/meta/entities/page', 'GET');
    expect(request.request.params.get('search')).toBe('about');
    expect(request.request.params.get('per_page')).toBe('100');
    request.flush(page());
  });

  /** Clearing is done with an empty string: the API drops nulls before saving. */
  it('sends empty strings, never nulls, when clearing a setting', () => {
    service
      .updateSettings({
        seo_google_analytics_id: '',
        seo_robots_custom: 'User-agent: *',
        seo_noindex_out_of_stock: true,
        seo_sitemap_change_frequency: 'daily',
      })
      .subscribe();

    const body = expectOne('/seo/settings', 'PUT').request.body as Record<string, unknown>;
    expect(body['seo_google_analytics_id']).toBe('');
    expect(body['seo_google_analytics_id']).not.toBeNull();
    expect(body['seo_sitemap_change_frequency']).toBe('daily');
  });

  it('queues a sitemap rebuild with no body', () => {
    service.regenerateSitemap().subscribe();
    const request = expectOne('/seo/sitemap/regenerate', 'POST');
    expect(request.request.body).toBeNull();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('seo domain rules', () => {
  /** The server's `SeoEntityType::slug()` mapping, mirrored one place only. */
  it('maps every entity type to the slug the route expects', () => {
    expect(seoEntitySlug(SeoEntityType.PRODUCT)).toBe('product');
    expect(seoEntitySlug(SeoEntityType.CATEGORY)).toBe('category');
    expect(seoEntitySlug(SeoEntityType.PAGE)).toBe('page');
    expect(seoEntitySlug(SeoEntityType.BRAND)).toBe('brand');
  });

  /** The one loop the client can refuse without a round trip. */
  it('checks direct self-redirects while leaving URL normalization to the API', () => {
    expect(isSelfRedirect('/old', '/old')).toBe(true);
    expect(isSelfRedirect('/Old/', '/old')).toBe(false);
    expect(isSelfRedirect(' /old ', '/old')).toBe(true);
    expect(isSelfRedirect('/old', '/new')).toBe(false);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
}
