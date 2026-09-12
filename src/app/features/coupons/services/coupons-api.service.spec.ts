import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CouponType } from '@domain/enums/coupon-type';
import { hasRedemptions } from '@domain/models/coupon.model';
import { CouponsApiService } from './coupons-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('CouponsApiService', () => {
  let service: CouponsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CouponsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the whitelisted filters and never a tenant', () => {
    service
      .listRecords({ type: CouponType.PERCENTAGE, isActive: 1, active: 0, firstOrderOnly: 1 })
      .subscribe();

    const request = expectOne('/coupons', 'GET');
    expect(request.request.params.get('type')).toBe('percentage');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.get('active')).toBe('0');
    expect(request.request.params.get('firstOrderOnly')).toBe('1');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
  it('sends the page size the index actually reads', () => {
    service.listRecords().subscribe();

    const request = expectOne('/coupons', 'GET');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush(page());
  });

  /** Only `id`, `created_at` and `updated_at` survive `indexSortableColumns`. */
  it('forwards sort as sortBy and sortDirection', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();

    const request = expectOne('/coupons', 'GET');
    expect(request.request.params.get('sortBy')).toBe('created_at');
    expect(request.request.params.get('sortDirection')).toBe('asc');
    request.flush(page());
  });

  /**
   * The reason this spec exists. An export of "page 3" is never what was meant,
   * and the file is sorted in the spreadsheet, so neither rides along.
   */
  it('exports with the list filters but no paging or sorting', () => {
    service
      .exportFile({
        type: CouponType.FIXED,
        page: 3,
        per_page: 50,
        sort: { field: 'id', direction: 'desc' },
      })
      .subscribe();

    const request = expectOne('/coupons/export', 'GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('type')).toBe('fixed');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('per_page')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
  });

  it('reads redemptions from the nested route', () => {
    service.listRedemptions(5, { orderId: 9 }).subscribe();

    const request = expectOne('/coupons/5/redemptions', 'GET');
    expect(request.request.params.get('orderId')).toBe('9');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush(page());
  });

  /** The restriction arrays replace the stored set, so they go as given. */
  it('sends restriction ids as arrays under their own keys', () => {
    service
      .createRecord({
        code: 'SPRING',
        type: CouponType.PERCENTAGE,
        value: '10.00',
        is_active: 1,
        en: { name: 'Spring', description: null },
        ar: { name: 'ربيع', description: null },
        product_ids: [1, 2],
        category_ids: [],
      })
      .subscribe();

    const body = expectOne('/coupons', 'POST').request.body as Record<string, unknown>;
    expect(body['product_ids']).toEqual([1, 2]);
    expect(body['category_ids']).toEqual([]);
    expect(body['en']).toEqual({ name: 'Spring', description: null });
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** A decimal stays a string all the way to the wire. */
  it('sends coupon amounts as strings', () => {
    service.updateRecord(5, { value: '12.50', min_order_amount: '100.00' }).subscribe();

    const body = expectOne('/coupons/5', 'PUT').request.body as Record<string, unknown>;
    expect(body['value']).toBe('12.50');
    expect(body['min_order_amount']).toBe('100.00');
  });

  /** Routes this module does not have are removed, not left to 404 at runtime. */
  it('exposes no toggle, async export, import or dropdown', () => {
    expect(service.toggleActive).toBeUndefined();
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.startImport).toBeUndefined();
    expect(service.listDropdown).toBeUndefined();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * A hint for the delete prompt, not a guard: `redemptions_count` rides on the
 * index only, and the server refuses the delete regardless.
 */
describe('coupon redemption hint', () => {
  it('reports a redeemed coupon', () => {
    expect(hasRedemptions({ redemptions_count: 3 })).toBe(true);
  });

  it('treats an absent count as "not known to be redeemed"', () => {
    expect(hasRedemptions({ redemptions_count: 0 })).toBe(false);
    expect(hasRedemptions({})).toBe(false);
  });
});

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
