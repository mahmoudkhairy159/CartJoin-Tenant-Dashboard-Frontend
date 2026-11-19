import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { ApiError } from '@core/models/api-error.model';
import {
  FLASH_SALE_IMAGE_MAX_BYTES,
  canActivateFlashSale,
  canCancelFlashSale,
  canEndFlashSale,
  validateFlashSaleImage,
} from '@domain/models/flash-sale.model';
import { FlashSalesApiService } from './flash-sales-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('FlashSalesApiService', () => {
  let service: FlashSalesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FlashSalesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the whitelisted filters and never a tenant', () => {
    service.listRecords({ status: FlashSaleStatus.ACTIVE }).subscribe();

    const request = expectOne('/flash-sales', 'GET');
    expect(request.request.params.get('status')).toBe(String(FlashSaleStatus.ACTIVE));
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * The reason this spec exists. The form keeps its locale maps under each
   * field; the wire shape is locale-first, like the rest of the surface, and
   * sending the field-first shape here is a 422.
   */
  it('regroups the form-s per-field locale maps into locale-first payloads', () => {
    service.createRecord({ name: { en: 'Weekend', ar: 'نهاية الأسبوع' } }).subscribe();

    const body = expectOne('/flash-sales', 'POST').request.body as Record<string, unknown>;
    expect(body['en']).toEqual({ name: 'Weekend' });
    expect(body['ar']).toEqual({ name: 'نهاية الأسبوع' });
    expect(Object.keys(body)).not.toContain('name');
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** Status is not a write field on either request. */
  it('never sends a status on create or update', () => {
    service.createRecord({ name: { en: 'Weekend' } }).subscribe();
    expect(Object.keys(expectOne('/flash-sales', 'POST').request.body as object)).not.toContain(
      'status',
    );

    service.updateRecord(3, { name: { en: 'Weekend sale' } }).subscribe();
    expect(Object.keys(expectOne('/flash-sales/3', 'PUT').request.body as object)).not.toContain(
      'status',
    );
  });

  it('uploads an image as multipart with locale-first keys', () => {
    service.createRecord({ name: { en: 'Weekend' }, image: imageFile('hero.png') }).subscribe();

    const body = expectOne('/flash-sales', 'POST').request.body as FormData;
    expect(body instanceof FormData).toBe(true);
    expect(body.get('en[name]')).toBe('Weekend');
    expect(body.get('image')).toBeInstanceOf(File);
  });

  /** Rejected before a byte is sent, in the shape a 422 would have arrived in. */
  it('refuses an unsupported image without making a request', () => {
    let error: ApiError | undefined;
    service
      .createRecord({ name: { en: 'Weekend' }, image: imageFile('hero.gif') })
      .subscribe({ error: (caught: ApiError) => (error = caught) });

    expect(error?.statusCode).toBe(422);
    expect(error?.errors?.['image']).toEqual(['flashSales.errors.imageUnsupported']);
  });

  it('replaces a campaign image via a method-spoofed multipart update', () => {
    const image = imageFile('hero.png');
    service.updateRecord(3, { name: { en: 'Weekend' }, image }).subscribe();

    const body = expectOne('/flash-sales/3', 'POST').request.body as FormData;
    expect(body.get('_method')).toBe('PUT');
    expect(body.get('en[name]')).toBe('Weekend');
    expect(body.get('image')).toEqual(image);
  });

  it('updates the existing enrollment by variant and sends atomic bulk rows', () => {
    service.updateProduct(3, 77, { sale_price: '19.99', per_buyer_limit: 2, is_active: 0 }).subscribe();
    expect(expectOne('/flash-sales/3/products/77', 'PATCH').request.body).toEqual({
      sale_price: '19.99', per_buyer_limit: 2, is_active: 0,
    });

    const products = [{ variant_id: 77, sale_price: '19.99', stock_limit: 20 }];
    service.addProducts(3, products).subscribe();
    expect(expectOne('/flash-sales/3/products/bulk', 'POST').request.body).toEqual({ products });
  });

  it('drives the three lifecycle routes separately', () => {
    service.activate(3).subscribe();
    expectOne('/flash-sales/3/activate', 'POST');

    service.end(3).subscribe();
    expectOne('/flash-sales/3/end', 'POST');

    service.cancel(3).subscribe();
    expectOne('/flash-sales/3/cancel', 'POST');
  });

  /** The path segment is the **variant** id, not the product row's id. */
  it('removes a sale product by variant id', () => {
    service.removeProduct(3, 77).subscribe();
    expectOne('/flash-sales/3/products/77', 'DELETE');
  });

  it('adds a sale product with a string price', () => {
    service.addProduct(3, { variant_id: 77, sale_price: '19.99', stock_limit: 10 }).subscribe();

    const body = expectOne('/flash-sales/3/products', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['sale_price']).toBe('19.99');
    expect(body['variant_id']).toBe(77);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** The transitions `FlashSaleService` enforces under a row lock. */
describe('flash sale lifecycle', () => {
  it('activates only a draft', () => {
    expect(canActivateFlashSale(FlashSaleStatus.DRAFT)).toBe(true);
    expect(canActivateFlashSale(FlashSaleStatus.ACTIVE)).toBe(false);
  });

  it('ends only a running sale', () => {
    expect(canEndFlashSale(FlashSaleStatus.ACTIVE)).toBe(true);
    expect(canEndFlashSale(FlashSaleStatus.DRAFT)).toBe(false);
    expect(canEndFlashSale(FlashSaleStatus.ENDED)).toBe(false);
  });

  it('cancels a draft or a running sale, but nothing finished', () => {
    expect(canCancelFlashSale(FlashSaleStatus.DRAFT)).toBe(true);
    expect(canCancelFlashSale(FlashSaleStatus.ACTIVE)).toBe(true);
    expect(canCancelFlashSale(FlashSaleStatus.ENDED)).toBe(false);
    expect(canCancelFlashSale(FlashSaleStatus.CANCELLED)).toBe(false);
    expect(canCancelFlashSale(null)).toBe(false);
  });
});

describe('flash sale image rules', () => {
  it('accepts every extension the mimes rule lists', () => {
    for (const name of ['a.jpeg', 'a.jpg', 'a.png', 'a.webp', 'A.PNG']) {
      expect(validateFlashSaleImage(imageFile(name))).toBeNull();
    }
  });

  it('rejects anything over the size cap', () => {
    const file = imageFile('a.png');
    Object.defineProperty(file, 'size', { value: FLASH_SALE_IMAGE_MAX_BYTES + 1 });

    expect(validateFlashSaleImage(file)).toBe('flashSales.errors.imageTooLarge');
  });
});

function imageFile(name: string): File {
  return new File(['x'], name);
}

function page() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { current_page: 1, per_page: 10, total: 0, last_page: 1, from: null, to: null },
    },
  };
}
