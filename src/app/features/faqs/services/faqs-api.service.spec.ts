import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { faqTranslation } from '@domain/models/faq.model';
import { FaqCategoriesApiService, FaqsApiService } from './faqs-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('FaqsApiService', () => {
  let service: FaqsApiService;
  let categories: FaqCategoriesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FaqsApiService);
    categories = TestBed.inject(FaqCategoriesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the three filters the FAQ list reads, and no tenant scope', () => {
    service.listRecords({ search: 'refund', faqCategoryId: 3, isActive: 1 }).subscribe();

    const request = expectOne('/faqs', 'GET');
    expect(request.request.params.get('search')).toBe('refund');
    expect(request.request.params.get('faqCategoryId')).toBe('3');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** `toggle-is-active` is PATCH here, matching the route file. */
  it('toggles with PATCH', () => {
    service.toggleActive(7).subscribe();
    expectOne('/faqs/7/toggle-is-active', 'PATCH');
  });

  /**
   * The reason this spec exists. `reorder` takes the **complete** ordered id
   * list on a `PUT` declared before the apiResource, so `reorder` is never
   * captured as a numeric id.
   */
  it('submits the whole order to its own route', () => {
    service.reorder({ ids: [3, 1, 2] }).subscribe();

    const request = expectOne('/faqs/reorder', 'PUT');
    expect(request.request.body).toEqual({ ids: [3, 1, 2] });
  });

  it('sends both locales on create, because both are required', () => {
    service
      .createRecord({
        faq_category_id: 3,
        sort_order: 1,
        is_active: 1,
        en: { question: 'Can I return this?', answer: '<p>Yes.</p>' },
        ar: { question: 'هل يمكنني الإرجاع؟', answer: '<p>نعم.</p>' },
      })
      .subscribe();

    const body = expectOne('/faqs', 'POST').request.body as Record<string, unknown>;
    expect(body['en']).toEqual({ question: 'Can I return this?', answer: '<p>Yes.</p>' });
    expect(body['ar']).toBeTruthy();
    expect(body['is_active']).toBe(1);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /**
   * There is no `list-dropdown` on this guard, so the picker reads the list
   * and projects it — and asks for active rows only.
   */
  it('builds category options from the list, filtered to active', () => {
    let options: { items: { id: number; name: string }[] } | undefined;
    categories.optionsSource({ search: 'ship' }).subscribe((value) => (options = value));

    const request = expectOne('/faq-categories', 'GET');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.get('search')).toBe('ship');

    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 4, name: 'Shipping' }],
        meta: { current_page: 1, last_page: 1, per_page: 100, total: 1 },
      },
    });

    expect(options?.items).toEqual([{ id: 4, name: 'Shipping' }]);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * `FaqFilter::dateRange()` and `FaqCategoryFilter::dateRange()` both return the
 * builder untouched for anything that is not `count($dates) === 2`, so a
 * comma-joined scalar would silently filter nothing. Both lists must send the
 * pair as a real query array — and send nothing at all when it is unset.
 */
describe('FAQ dateRange wire format', () => {
  let service: FaqsApiService;
  let categories: FaqCategoriesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FaqsApiService);
    categories = TestBed.inject(FaqCategoriesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();
    categories.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    for (const path of ['/faqs', '/faq-categories']) {
      const request = http.expectOne((r) => r.url === apiUrl(path) && r.method === 'GET');
      expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
      expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
      expect(request.request.params.has('dateRange')).toBe(false);
      request.flush(page());
    }
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listRecords({ search: 'refund' }).subscribe();
    categories.listRecords({ search: 'refund' }).subscribe();

    for (const path of ['/faqs', '/faq-categories']) {
      const request = http.expectOne((r) => r.url === apiUrl(path) && r.method === 'GET');
      expect(request.request.params.has('dateRange[0]')).toBe(false);
      expect(request.request.params.has('dateRange[1]')).toBe(false);
      expect(request.request.params.has('dateRange')).toBe(false);
      request.flush(page());
    }
  });
});

describe('faq domain helpers', () => {
  /** A bundle may be absent entirely, or missing the locale asked for. */
  it('reads a locale from a translation bundle without assuming it exists', () => {
    expect(faqTranslation({ en: { question: 'Q' } }, 'en')).toEqual({ question: 'Q' });
    expect(faqTranslation({ en: { question: 'Q' } }, 'ar')).toEqual({});
    expect(faqTranslation(null, 'en')).toEqual({});
    expect(faqTranslation(undefined, 'en')).toEqual({});
  });
});

function page() {
  return {
    success: true,
    statusCode: 200,
    data: { data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } },
  };
}
