import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { canTransitionReturn, isTerminalReturnStatus } from '@domain/models/order-return.model';
import { ReturnsApiService } from './returns-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ReturnsApiService', () => {
  let service: ReturnsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReturnsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gives each handling step its own route', () => {
    service.list().subscribe();
    expectOne('/returns', 'GET').flush(page());

    service.show(2).subscribe();
    expectOne('/returns/2', 'GET').flush(envelope(orderReturn()));

    service.approve(2).subscribe();
    expectOne('/returns/2/approve', 'POST').flush(envelope(orderReturn()));

    service.reject(2, { reason: 'Past the window' }).subscribe();
    expectOne('/returns/2/reject', 'POST').flush(envelope(orderReturn()));

    service
      .markReceived(2, {
        items: [{ return_item_id: 9, quantity_received: 1, condition: ReturnItemCondition.GOOD }],
      })
      .subscribe();
    expectOne('/returns/2/mark-received', 'POST').flush(envelope(orderReturn()));

    service.restock(2).subscribe();
    expectOne('/returns/2/restock', 'POST').flush(envelope(orderReturn()));

    service.refund(2, { method: ReturnRefundMethod.STORE_CREDIT }).subscribe();
    expectOne('/returns/2/refund', 'POST').flush(envelope(orderReturn()));
  });

  /** `status` is declared `prohibited`, so sending one is a 422, not a no-op. */
  it('sends only notes on update', () => {
    service.update(2, { notes: 'Customer called' }).subscribe();

    const body = expectOne('/returns/2', 'PUT').request.body as Record<string, unknown>;
    expect(body).toEqual({ notes: 'Customer called' });
    expect(Object.keys(body)).not.toContain('status');
  });

  /** `amount` is `prohibited`; the figure is computed server-side. */
  it('sends only the method on refund', () => {
    service.refund(2, { method: ReturnRefundMethod.ORIGINAL_PAYMENT }).subscribe();

    const body = expectOne('/returns/2/refund', 'POST').request.body as Record<string, unknown>;
    expect(body).toEqual({ method: ReturnRefundMethod.ORIGINAL_PAYMENT });
    expect(Object.keys(body)).not.toContain('amount');
  });

  /** Which lines to restock was decided at inspection, so this carries nothing. */
  it('sends an empty body on restock', () => {
    service.restock(2).subscribe();

    const body = expectOne('/returns/2/restock', 'POST').request.body as Record<string, unknown>;
    expect(body).toEqual({});
  });

  it('sends the inspection lines with their condition and restock flag', () => {
    service
      .markReceived(2, {
        items: [
          {
            return_item_id: 9,
            quantity_received: 2,
            condition: ReturnItemCondition.DAMAGED,
            restock: false,
          },
        ],
      })
      .subscribe();

    const body = expectOne('/returns/2/mark-received', 'POST').request.body as {
      items: Record<string, unknown>[];
    };
    expect(body.items[0]).toEqual({
      return_item_id: 9,
      quantity_received: 2,
      condition: ReturnItemCondition.DAMAGED,
      restock: false,
    });
  });

  /** Unlike orders, this index does read `per_page`. */
  it('sends paging and the whitelisted filters', () => {
    service.list({ page: 2, per_page: 25, status: ReturnStatus.PENDING, orderId: 7 }).subscribe();

    const request = expectOne('/returns', 'GET');
    const params = request.request.params;
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('status')).toBe(String(ReturnStatus.PENDING));
    expect(params.get('orderId')).toBe('7');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  it('reads the return policy from its own path', () => {
    service.policy().subscribe();
    expectOne('/return-policy', 'GET').flush(envelope({ return_window_days: 14 }));
  });

  it('verifies a retained pickup with only the tracking number and receipt revision', () => {
    const pickup = { status: 'closed', revision: 6, manual_allowed: true, has_unresolved_pickup: false };
    service.recoverBostaPickup(2, '00091', 5).subscribe((data) => expect(data).toEqual(pickup));
    const request = expectOne('/returns/2/bosta-pickup/recover', 'POST');
    expect(request.request.body).toEqual({ tracking_number: '00091', revision: 5 });
    request.flush(envelope(pickup));
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** Mirrors `ReturnStatus::transitions()`. */
describe('return state machine', () => {
  it('allows the documented steps', () => {
    expect(canTransitionReturn(ReturnStatus.PENDING, ReturnStatus.APPROVED)).toBe(true);
    expect(canTransitionReturn(ReturnStatus.PENDING, ReturnStatus.REJECTED)).toBe(true);
    expect(canTransitionReturn(ReturnStatus.APPROVED, ReturnStatus.RECEIVED)).toBe(true);
    expect(canTransitionReturn(ReturnStatus.RECEIVED, ReturnStatus.RESTOCKED)).toBe(true);
    expect(canTransitionReturn(ReturnStatus.RESTOCKED, ReturnStatus.REFUNDED)).toBe(true);
  });

  /**
   * The write-off edge: a return where nothing is fit to resell never reaches
   * `restocked`, so without this it could not be refunded at all.
   */
  it('allows refunding straight from received', () => {
    expect(canTransitionReturn(ReturnStatus.RECEIVED, ReturnStatus.REFUNDED)).toBe(true);
    expect(canTransitionReturn(ReturnStatus.RECEIVED, ReturnStatus.EXCHANGED)).toBe(true);
  });

  it('refuses to skip the inspection', () => {
    expect(canTransitionReturn(ReturnStatus.APPROVED, ReturnStatus.RESTOCKED)).toBe(false);
    expect(canTransitionReturn(ReturnStatus.APPROVED, ReturnStatus.REFUNDED)).toBe(false);
    expect(canTransitionReturn(ReturnStatus.PENDING, ReturnStatus.RECEIVED)).toBe(false);
  });

  it('treats rejected, refunded and exchanged as terminal', () => {
    expect(isTerminalReturnStatus(ReturnStatus.REJECTED)).toBe(true);
    expect(isTerminalReturnStatus(ReturnStatus.REFUNDED)).toBe(true);
    expect(isTerminalReturnStatus(ReturnStatus.EXCHANGED)).toBe(true);
    expect(isTerminalReturnStatus(ReturnStatus.RECEIVED)).toBe(false);
  });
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

function orderReturn() {
  return {
    id: 2,
    tenant_id: 1,
    order_id: 7,
    user_id: 5,
    return_number: 'RET-1',
    status: ReturnStatus.PENDING,
    status_label: 'Pending',
    reason: 'Wrong size',
    notes: null,
    refund_method: null,
    refund_method_label: null,
    approved_by_type: null,
    approved_by_id: null,
    approved_at: null,
    rejected_at: null,
    rejection_reason: null,
    received_at: null,
    restocked_at: null,
    refunded_at: null,
    created_at: null,
    updated_at: null,
  };
}
