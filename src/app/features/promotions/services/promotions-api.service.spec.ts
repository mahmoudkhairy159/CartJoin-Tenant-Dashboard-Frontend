import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PromotionStatus } from '@domain/enums/promotion-status';
import { PROMOTION_UPDATABLE_STATUSES, canActivatePromotion } from '@domain/models/promotion.model';
import { PromotionsApiService } from './promotions-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('PromotionsApiService', () => {
  let service: PromotionsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PromotionsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the whitelisted filters and never a tenant', () => {
    service.listRecords({ status: PromotionStatus.ACTIVE, type: 'bogo' }).subscribe();

    const request = expectOne('/promotions', 'GET');
    expect(request.request.params.get('status')).toBe(String(PromotionStatus.ACTIVE));
    expect(request.request.params.get('type')).toBe('bogo');
    expect(request.request.params.get('per_page')).toBe('10');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** Activation is its own route because it runs the overlap check. */
  it('activates on the dedicated route with no body', () => {
    service.activate(4).subscribe();

    const request = expectOne('/promotions/4/activate', 'POST');
    expect(request.request.body).toBeNull();
  });

  /** Rules and rewards replace the stored set, so they go as given. */
  it('sends rules and rewards as arrays of free-form entries', () => {
    service
      .createRecord({
        name: 'Buy one get one',
        type: 'bogo',
        rules: [{ condition_type: 'cart_total', payload_json: { min: 100 } }],
        rewards: [{ reward_type: 'free_item', payload_json: null }],
      })
      .subscribe();

    const body = expectOne('/promotions', 'POST').request.body as Record<string, unknown>;
    expect(body['rules']).toEqual([{ condition_type: 'cart_total', payload_json: { min: 100 } }]);
    expect(body['rewards']).toEqual([{ reward_type: 'free_item', payload_json: null }]);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('exposes no export, import, toggle or dropdown', () => {
    expect(service.toggleActive).toBeUndefined();
    expect(service.startExport).toBeUndefined();
    expect(service.downloadSyncExport).toBeUndefined();
    expect(service.startImport).toBeUndefined();
    expect(service.listDropdown).toBeUndefined();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * The lifecycle rules the write requests encode. These are hints for the UI;
 * the server refuses anything else with a 422 regardless.
 */
describe('promotion lifecycle', () => {
  it('offers activation only for a draft', () => {
    expect(canActivatePromotion(PromotionStatus.DRAFT)).toBe(true);
    expect(canActivatePromotion(PromotionStatus.ACTIVE)).toBe(false);
    expect(canActivatePromotion(PromotionStatus.ENDED)).toBe(false);
    expect(canActivatePromotion(null)).toBe(false);
  });

  /** `UpdatePromotionRequest` leaves `ACTIVE` out on purpose. */
  it('never offers active as an editable status', () => {
    expect(PROMOTION_UPDATABLE_STATUSES).not.toContain(PromotionStatus.ACTIVE);
    expect(PROMOTION_UPDATABLE_STATUSES).toContain(PromotionStatus.DRAFT);
    expect(PROMOTION_UPDATABLE_STATUSES).toContain(PromotionStatus.ENDED);
    expect(PROMOTION_UPDATABLE_STATUSES).toContain(PromotionStatus.CANCELLED);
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
