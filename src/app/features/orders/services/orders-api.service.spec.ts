import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { canTransitionOrder, isTerminalOrderStatus } from '@domain/models/order.model';
import { OrdersApiService } from './orders-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('OrdersApiService', () => {
  let service: OrdersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OrdersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches the printable confirmation as a blob from the exact order', () => {
    const received = vi.fn();
    service.confirmation(4).subscribe(received);
    const request = http.expectOne(apiUrl('/orders/4/confirmation'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    const confirmation = new Blob(['Order confirmation'], { type: 'text/html' });
    request.flush(confirmation);
    expect(received).toHaveBeenCalledWith(confirmation);
  });

  it('uses the order paths and their verbs', () => {
    service.list().subscribe();
    expectOne('/orders', 'GET').flush(page());

    service.show(4).subscribe();
    expectOne('/orders/4', 'GET').flush(envelope(order()));

    // Status is a PUT; cancel and notes are POSTs.
    service.updateStatus(4, { status: OrderStatus.CONFIRMED }).subscribe();
    expectOne('/orders/4/status', 'PUT').flush(envelope(order()));

    service.cancel(4).subscribe();
    expectOne('/orders/4/cancel', 'POST').flush(envelope(order()));

    service.addNote(4, { body: 'Called the customer' }).subscribe();
    expectOne('/orders/4/notes', 'POST').flush(envelope({ id: 1 }), {
      status: 201,
      statusText: 'Created',
    });
  });

  it('sends only the filters OrderFilter implements', () => {
    service
      .list({
        search: 'ORD-1',
        status: OrderStatus.PROCESSING,
        paymentStatus: OrderPaymentStatus.PAID,
        userId: 5,
      })
      .subscribe();

    const request = expectOne('/orders', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('ORD-1');
    expect(params.get('status')).toBe(OrderStatus.PROCESSING);
    expect(params.get('paymentStatus')).toBe(OrderPaymentStatus.PAID);
    expect(params.get('userId')).toBe('5');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * The backend hardcodes 15 and `OrderFilter` has no `perPage` method, so a
   * page size on the wire would be silently ignored. Sending one anyway would
   * suggest to a reader that it works.
   */
  it('never sends a page size', () => {
    service.list({ page: 3 }).subscribe();

    const params = expectOne('/orders', 'GET').request.params;
    expect(params.get('page')).toBe('3');
    expect(params.has('per_page')).toBe(false);
    expect(params.has('perPage')).toBe(false);
  });

  it('sends the status as a string value with an optional comment', () => {
    service
      .updateStatus(4, { status: OrderStatus.SHIPPED, comment: 'Handed to courier' })
      .subscribe();

    const body = expectOne('/orders/4/status', 'PUT').request.body as Record<string, unknown>;
    expect(body['status']).toBe('shipped');
    expect(body['comment']).toBe('Handed to courier');
  });

  /** The cancel route's field is `reason`; the status route's is `comment`. */
  it('sends a cancellation reason, not a comment', () => {
    service.cancel(4, { reason: 'Out of stock' }).subscribe();

    const body = expectOne('/orders/4/cancel', 'POST').request.body as Record<string, unknown>;
    expect(body['reason']).toBe('Out of stock');
    expect(Object.keys(body)).not.toContain('comment');
    expect(Object.keys(body)).not.toContain('status');
  });

  it('starts an export of the selected orders and polls the private job', () => {
    const id = '2d24a18c-18d3-4e81-a5cb-118882393181';
    service.startExport({ page: 3, status: OrderStatus.PENDING }, [4]).subscribe((job) => {
      expect(job).toMatchObject({ job_id: id, status: 'QUEUED' });
    });
    const start = expectOne('/orders/exports', 'POST');
    expect(start.request.body).toMatchObject({ status: OrderStatus.PENDING, selected_ids: [4] });
    expect(start.request.body.page).toBeUndefined();
    start.flush({ data: { job_id: id, status: 'QUEUED' }, success: true, statusCode: 202 }, { status: 202, statusText: 'Accepted' });

    service.exportStatus(id).subscribe();
    expectOne(`/orders/exports/${id}`, 'GET').flush({ data: { job_id: id, status: 'COMPLETED' }, success: true, statusCode: 200 });
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * Mirrors `OrderService::TRANSITION_MAP`. If this drifts, the dashboard starts
 * offering moves the backend rejects, so the documented graph is pinned.
 */
describe('order state machine', () => {
  it('allows exactly the documented forward moves', () => {
    expect(canTransitionOrder(OrderStatus.PENDING, OrderStatus.CONFIRMED)).toBe(true);
    expect(canTransitionOrder(OrderStatus.CONFIRMED, OrderStatus.PROCESSING)).toBe(true);
    expect(canTransitionOrder(OrderStatus.PROCESSING, OrderStatus.SHIPPED)).toBe(false);
    expect(canTransitionOrder(OrderStatus.SHIPPED, OrderStatus.DELIVERED)).toBe(false);
    expect(canTransitionOrder(OrderStatus.DELIVERED, OrderStatus.REFUND_REQUESTED)).toBe(true);
    expect(canTransitionOrder(OrderStatus.REFUND_REQUESTED, OrderStatus.REFUNDED)).toBe(true);
    // The one backwards edge in the whole graph.
    expect(canTransitionOrder(OrderStatus.REFUND_REQUESTED, OrderStatus.CONFIRMED)).toBe(true);
  });

  it('allows cancellation only before shipping', () => {
    expect(canTransitionOrder(OrderStatus.PENDING, OrderStatus.CANCELLED)).toBe(true);
    expect(canTransitionOrder(OrderStatus.CONFIRMED, OrderStatus.CANCELLED)).toBe(true);
    expect(canTransitionOrder(OrderStatus.PROCESSING, OrderStatus.CANCELLED)).toBe(true);

    expect(canTransitionOrder(OrderStatus.SHIPPED, OrderStatus.CANCELLED)).toBe(false);
    expect(canTransitionOrder(OrderStatus.DELIVERED, OrderStatus.CANCELLED)).toBe(false);
  });

  it('refuses skipping a step', () => {
    expect(canTransitionOrder(OrderStatus.PENDING, OrderStatus.SHIPPED)).toBe(false);
    expect(canTransitionOrder(OrderStatus.CONFIRMED, OrderStatus.DELIVERED)).toBe(false);
  });

  it('treats cancelled and refunded as terminal', () => {
    expect(isTerminalOrderStatus(OrderStatus.CANCELLED)).toBe(true);
    expect(isTerminalOrderStatus(OrderStatus.REFUNDED)).toBe(true);
    expect(isTerminalOrderStatus(OrderStatus.PENDING)).toBe(false);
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

function order() {
  return {
    id: 4,
    tenant_id: 1,
    user_id: 5,
    vendor_id: null,
    order_number: 'ORD-1',
    status: OrderStatus.PENDING,
    status_label: 'Pending',
    payment_status: OrderPaymentStatus.PENDING,
    shipping_status: null,
    subtotal: '100.00',
    discount_total: '0.00',
    coupon_discount: '0.00',
    coupon_code: null,
    tax_total: '0.00',
    shipping_total: '0.00',
    grand_total: '100.00',
    payable_total: '100.00',
    gift_card_total: '0.00',
    wallet_total: '0.00',
    external_payment_due: '100.00',
    currency_id: 1,
    placed_at: null,
    invoice_id: null,
    created_at: null,
    updated_at: null,
  };
}
