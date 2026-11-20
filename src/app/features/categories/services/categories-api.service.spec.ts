import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CategoriesApiService } from './categories-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('CategoriesApiService', () => {
  let service: CategoriesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CategoriesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Categories sit under a module prefix: `/category/categories`, not `/categories`. */
  it('uses the module-prefixed paths declared in Modules/Category/routes/tenant-api.php', () => {
    service.listRecords().subscribe();
    expectOne('/category/categories', 'GET').flush(page());

    service.show(5).subscribe();
    expectOne('/category/categories/5', 'GET').flush(envelope(category()));

    service.dropdown().subscribe();
    expectOne('/category/categories/list-dropdown', 'GET').flush(page());

    service.tree().subscribe();
    expectOne('/category/categories/tree', 'GET').flush(envelope([]));

    service.toggleActive(5).subscribe();
    expectOne('/category/categories/5/toggle-is-active', 'PATCH').flush(envelope(category()));

    service.destroy(5).subscribe();
    expectOne('/category/categories/5', 'DELETE').flush(envelope(null));
  });

  /**
   * The platform-admin tree takes a mandatory `tenant_id` and 500s without one.
   * Here the controller reads the acting store from the token, so the call is
   * bare — sending a tenant would be both wrong and unnecessary.
   */
  it('pages one branch within the authenticated tenant', () => {
    service.tree({ parentId: 8, page: 2, per_page: 10 }).subscribe();

    const request = expectOne('/category/categories/tree', 'GET');
    expect(request.request.params.keys()).toEqual(['parent_id', 'page', 'per_page']);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(envelope([]));
  });

  it('sends no tenant scope on the list or the dropdown', () => {
    service.listRecords({ search: 'shoes', isActive: 1, parentId: 2 }).subscribe();
    const list = expectOne('/category/categories', 'GET');
    expect(list.request.params.get('search')).toBe('shoes');
    expect(list.request.params.get('parentId')).toBe('2');
    expect(list.request.params.has('tenantId')).toBe(false);
    list.flush(page());

    service.dropdown({ search: 'shoes' }).subscribe();
    const dropdown = expectOne('/category/categories/list-dropdown', 'GET');
    expect(dropdown.request.params.has('tenantId')).toBe(false);
    dropdown.flush(page());
  });

  /**
   * `CategoryFilter::dateRange()` returns the builder untouched for anything
   * that is not `count($dates) === 2`, so a comma-joined scalar would silently
   * filter nothing. It must go out as a real query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = expectOne('/category/categories', 'GET');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listRecords({ isActive: 1 }).subscribe();

    const request = expectOne('/category/categories', 'GET');
    expect(request.request.params.has('dateRange')).toBe(false);
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(page());
  });

  it('never sends tenant_id in a write payload', () => {
    service.createRecord(payload()).subscribe();

    const request = expectOne('/category/categories', 'POST');
    expect(Object.keys(request.request.body as object)).not.toContain('tenant_id');
    request.flush(envelope(category()));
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

function category() {
  return {
    id: 5,
    tenant_id: 1,
    parent_id: null,
    name: 'Shoes',
    slug: 'shoes',
    sort_order: null,
    is_active: 1,
    image_url: null,
    icon_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}

function payload() {
  return {
    en: {
      name: 'Shoes',
      slug: 'shoes',
      meta_title: null,
      meta_description: null,
      description: null,
    },
    ar: {
      name: 'أحذية',
      slug: 'ahthya',
      meta_title: null,
      meta_description: null,
      description: null,
    },
    parent_id: null,
    sort_order: null,
    is_active: 1 as const,
  };
}
