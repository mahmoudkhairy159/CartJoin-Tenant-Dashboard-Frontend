import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProductPriceType } from '@domain/enums/product-price-type';
import { ProductPricesApiService } from './product-prices-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ProductPricesApiService', () => {
  let service: ProductPricesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductPricesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** A bare path, no module prefix — unlike products under `product/`. */
  it('uses the bare product-prices path', () => {
    service.listRecords().subscribe();
    expectOne('/product-prices', 'GET').flush(page());

    service.show(5).subscribe();
    expectOne('/product-prices/5', 'GET').flush(envelope(price()));

    service.destroy(5).subscribe();
    expectOne('/product-prices/5', 'DELETE').flush(envelope(null));
  });

  it('sends only the scalar filters the index whitelists', () => {
    service
      .listRecords({
        search: 'SKU',
        variantId: 11,
        type: ProductPriceType.WHOLESALE,
        minQty: 10,
        active: 1,
      })
      .subscribe();

    const request = expectOne('/product-prices', 'GET');
    const params = request.request.params;
    expect(params.get('variantId')).toBe('11');
    expect(params.get('type')).toBe(String(ProductPriceType.WHOLESALE));
    expect(params.get('minQty')).toBe('10');
    expect(params.get('active')).toBe('1');
    // Both are whitelisted server-side but are pairs with no shared control.
    expect(params.has('priceRange')).toBe(false);
    expect(params.has('dateRange')).toBe(false);
    expect(params.has('tenantId')).toBe(false);
    expect(params.has('vendorId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** Only `id`, `created_at` and `updated_at` are honoured server-side. */
  it('drops a sort the backend would ignore', () => {
    service.listRecords({ sort: { field: 'variant_name', direction: 'desc' } }).subscribe();
    const dropped = expectOne('/product-prices', 'GET');
    expect(dropped.request.params.has('sortBy')).toBe(false);
    dropped.flush(page());

    service.listRecords({ sort: { field: 'created_at', direction: 'desc' } }).subscribe();
    const kept = expectOne('/product-prices', 'GET');
    expect(kept.request.params.get('sortBy')).toBe('created_at');
    expect(kept.request.params.get('sortDirection')).toBe('desc');
    kept.flush(page());
  });

  it('sends the price as a string and never a tenant', () => {
    service
      .createRecord({
        variant_id: 11,
        type: ProductPriceType.REGULAR,
        price: '19.99',
        min_quantity: 1,
      })
      .subscribe();

    const body = expectOne('/product-prices', 'POST').request.body as Record<string, unknown>;
    expect(body['price']).toBe('19.99');
    expect(typeof body['price']).toBe('string');
    expect(Object.keys(body)).not.toContain('tenant_id');
    expect(Object.keys(body)).not.toContain('vendor_id');
    // Neither request accepts it, so the form must never send it.
    expect(Object.keys(body)).not.toContain('is_active');
  });

  /** There is no toggle route; calling one would 404 against a real API. */
  it('refuses to toggle, because no such route exists', () => {
    expect(() => service.toggleActive()).toThrow();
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

function price() {
  return {
    id: 5,
    variant_id: 11,
    tenant_id: 1,
    vendor_id: null,
    type: ProductPriceType.REGULAR,
    type_label: 'Regular',
    price: '19.99',
    min_quantity: 1,
    start_at: null,
    end_at: null,
    is_active: true,
    created_at: null,
    updated_at: null,
  };
}
