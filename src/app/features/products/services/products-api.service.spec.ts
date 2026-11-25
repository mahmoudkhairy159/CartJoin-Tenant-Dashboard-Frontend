import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { ProductsApiService } from './products-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ProductsApiService', () => {
  let service: ProductsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Products sit under a module prefix: a bare `/products` path 404s. */
  it('uses the module-prefixed CRUD paths', () => {
    service.listRecords().subscribe();
    expectOne('/product/products', 'GET').flush(page());

    service.show(9).subscribe();
    expectOne('/product/products/9', 'GET').flush(envelope(product()));

    service.createRecord(payload()).subscribe();
    expectOne('/product/products', 'POST').flush(envelope(product()));

    service.updateRecord(9, payload()).subscribe();
    expectOne('/product/products/9', 'PUT').flush(envelope(product()));

    service.destroy(9).subscribe();
    expectOne('/product/products/9', 'DELETE').flush(envelope(null));
  });

  /**
   * The whole reason this feature is not a straight port: none of these routes
   * exist on the platform-admin guard.
   */
  it('reaches the tenant-only lifecycle, dropdown and bulk routes', () => {
    service.dropdown().subscribe();
    expectOne('/product/products/list-dropdown', 'GET').flush(page());

    const command = {
      idempotency_key: '7044dc9f-88ad-42c6-8919-b04d248f4005',
      expected_revision: 1,
      content_fingerprint: 'a'.repeat(64),
      message: 'Inspected the current public catalog content.',
    };
    service.publish(9, command).subscribe();
    const publish = expectOne('/product/products/9/publish', 'POST');
    expect(publish.request.body).toEqual(command);
    publish.flush(envelope(product()));

    service.unpublish(9).subscribe();
    expectOne('/product/products/9/unpublish', 'POST').flush(envelope(product()));

    service.import(new File(['a'], 'products.csv')).subscribe();
    expectOne('/product/products/import', 'POST').flush(envelope(null));
  });

  it('reaches the nested variant routes', () => {
    let variants: unknown;
    service.variants(9).subscribe((items) => variants = items);
    const firstPage = expectOne('/product/products/9/variants', 'GET');
    expect(firstPage.request.params.get('page')).toBe('1');
    firstPage.flush(envelope({
      data: [variant()],
      pagination: { current_page: 1, last_page: 2, total: 2, per_page: 100 },
    }));
    const secondPage = expectOne('/product/products/9/variants', 'GET');
    expect(secondPage.request.params.get('page')).toBe('2');
    secondPage.flush(envelope({
      data: [{ ...variant(), id: 5 }],
      pagination: { current_page: 2, last_page: 2, total: 2, per_page: 100 },
    }));
    expect(variants).toEqual([variant(), { ...variant(), id: 5 }]);

    service.generateVariants(9, { matrix: [[1, 2], [3]] }).subscribe();
    const generate = expectOne('/product/products/9/variants/generate', 'POST');
    expect(generate.request.body).toEqual({ matrix: [[1, 2], [3]] });
    generate.flush(envelope([]));

    service.updateVariant(9, 4, { price: 12.5 }).subscribe();
    expectOne('/product/products/9/variants/4', 'PUT').flush(envelope(variant()));

    service.destroyVariant(9, 4).subscribe();
    expectOne('/product/products/9/variants/4', 'DELETE').flush(envelope(null));
  });

  it('reaches the nested image routes', () => {
    service.uploadImage(9, new File(['a'], 'photo.png'), 'Front').subscribe();
    const upload = expectOne('/product/products/9/images', 'POST');
    const body = upload.request.body as FormData;
    expect(body.get('alt_text')).toBe('Front');
    upload.flush(envelope({ id: 1, url: 'https://cdn/1.png' }));

    service.reorderImages(9, { ids: [3, 1, 2] }).subscribe();
    const reorder = expectOne('/product/products/9/images/reorder', 'PUT');
    expect(reorder.request.body).toEqual({ ids: [3, 1, 2] });
    reorder.flush(envelope([]));

    service.deleteImage(9, 1).subscribe();
    expectOne('/product/products/9/images/1', 'DELETE').flush(envelope(null));
  });

  it('sends the list filters the backend implements, and no tenant scope', () => {
    service
      .listRecords({
        search: 'boot',
        brandId: 2,
        categoryId: 3,
        vendorId: 4,
        status: ProductStatus.ACTIVE,
        type: ProductType.SIMPLE,
        isFeatured: 1,
      })
      .subscribe();

    const request = expectOne('/product/products', 'GET');
    const params = request.request.params;
    expect(params.get('brandId')).toBe('2');
    expect(params.get('categoryId')).toBe('3');
    // A store's catalog can carry vendor-supplied products, so this one is real.
    expect(params.get('vendorId')).toBe('4');
    expect(params.get('isFeatured')).toBe('1');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * `ProductFilter::dateRange()` returns the builder untouched for anything
   * that is not `count($dates) === 2`, so a comma-joined scalar would silently
   * filter nothing. It must go out as a real query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = expectOne('/product/products', 'GET');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listRecords({ isFeatured: 1 }).subscribe();

    const request = expectOne('/product/products', 'GET');
    expect(request.request.params.has('dateRange')).toBe(false);
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(page());
  });

  /**
   * `exportFilters()` is narrower than the list's and paging makes no sense for
   * a file, so `categoryId`, `isFeatured` and the page are all dropped rather
   * than sent to be ignored.
   */
  it('narrows the export query to what the export endpoint reads', () => {
    service
      .exportFile({
        page: 2,
        per_page: 50,
        search: 'boot',
        brandId: 2,
        categoryId: 3,
        isFeatured: 1,
        status: ProductStatus.ACTIVE,
      })
      .subscribe();

    const request = expectOne('/product/products/export', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('boot');
    expect(params.get('brandId')).toBe('2');
    expect(params.get('status')).toBe(String(ProductStatus.ACTIVE));
    expect(params.has('categoryId')).toBe(false);
    expect(params.has('isFeatured')).toBe(false);
    expect(params.has('page')).toBe(false);
    expect(params.has('per_page')).toBe(false);
    request.flush(new Blob(['x']));
  });

  it('never sends tenant_id in a write payload', () => {
    service.createRecord(payload()).subscribe();

    const request = expectOne('/product/products', 'POST');
    expect(Object.keys(request.request.body as object)).not.toContain('tenant_id');
    request.flush(envelope(product()));
  });

  /**
   * Export streams synchronously and import has no preview, so the queued-job
   * helpers would all reach routes that do not exist. There is no
   * `toggle-is-active` either — publishing is the lifecycle here.
   */
  it('shadows the inherited helpers that map to no route', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.startImportValidation).toBeUndefined();
    expect(service.toggleActive).toBeUndefined();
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

function product() {
  return {
    id: 9,
    tenant_id: 1,
    vendor_id: null,
    brand_id: null,
    sku: 'BOOT-1',
    slug: 'boot',
    type: ProductType.SIMPLE,
    status: ProductStatus.ACTIVE,
    is_featured: false,
    published_at: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    name: 'Boot',
  };
}

function variant() {
  return {
    id: 4,
    product_id: 9,
    tenant_id: 1,
    sku: 'BOOT-1-RED',
    name: 'Red',
    description: null,
    price: 12.5,
    compare_at_price: null,
    cost_price: null,
    weight: null,
    image_id: null,
    is_active: true,
    sort_order: 1,
    created_at: null,
    updated_at: null,
  };
}

function payload() {
  return {
    type: ProductType.SIMPLE,
    status: ProductStatus.DRAFT,
    en: { name: 'Boot' },
    ar: { name: 'حذاء' },
  };
}
