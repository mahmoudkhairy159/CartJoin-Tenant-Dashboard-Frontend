import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { Order, OrderAddress } from '@domain/models/order.model';
import { OrderAmendmentsComponent } from './order-amendments.component';
import { OrderDetailComponent } from './order-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('OrderDetailComponent', () => {
  let fixture: ComponentFixture<OrderDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [OrderDetailComponent],
      providers: [
        provideRouter([{ path: 'orders', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id: '4' }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render(overrides: Partial<Order> = {}): void {
    fixture = TestBed.createComponent(OrderDetailComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/orders/4'))
      .flush(envelope({ ...order(), ...overrides }));
    fixture.detectChanges();
  }

  afterEach(() => {
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(order()));
        }
      });
    http.verify();
  });

  /**
   * Cancellation is excluded from the forward moves even though it is in the
   * same transition map: it is a different route, a different key and a
   * different prompt.
   */
  it('separates the forward move from cancellation', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.PENDING });

    expect(fixture.componentInstance.availableTransitions()).toEqual([OrderStatus.CONFIRMED]);
    expect(fixture.componentInstance.canCancel()).toBe(true);
  });

  it('stops offering cancellation once the order has shipped', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.SHIPPED });

    expect(fixture.componentInstance.availableTransitions()).toEqual([]);
    expect(fixture.componentInstance.canCancel()).toBe(false);
  });

  it('honors retained partial-handoff cancellation capability before whole-order shipment', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.CONFIRMED, can_cancel: false });
    expect(fixture.componentInstance.canCancel()).toBe(false);
    expect(fixture.componentInstance.availableTransitions()).toEqual([OrderStatus.PROCESSING]);
  });

  /** The one backwards edge in the graph, so worth pinning through the UI too. */
  it('does not offer refunded before financial refund settlement', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.REFUND_REQUESTED });

    expect(fixture.componentInstance.availableTransitions()).toEqual([OrderStatus.CONFIRMED]);
  });

  it('offers refunded after the payment is reported refunded, subject to server receipt checks', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.REFUND_REQUESTED, payment_status: OrderPaymentStatus.REFUNDED });
    expect(fixture.componentInstance.availableTransitions()).toEqual([OrderStatus.CONFIRMED, OrderStatus.REFUNDED]);
  });

  it('says so when the order has reached a terminal status', () => {
    setUp();
    signInAsOwner();
    render({ status: OrderStatus.CANCELLED });

    expect(fixture.componentInstance.isTerminal()).toBe(true);
    expect(fixture.componentInstance.availableTransitions()).toEqual([]);
    expect(find('order-terminal-notice')).not.toBeNull();
  });

  /** `orders.update_status` and `orders.cancel` are separate grants. */
  it('offers cancellation without the status key', () => {
    setUp();
    signInWith(['orders.show', 'orders.cancel'] as PermissionKey[]);
    render({ status: OrderStatus.PENDING });

    expect(fixture.componentInstance.availableTransitions()).toEqual([]);
    expect(fixture.componentInstance.canCancel()).toBe(true);
  });

  it('offers nothing at all to a read-only role', () => {
    setUp();
    signInWith(['orders.show'] as PermissionKey[]);
    render({ status: OrderStatus.PENDING });

    expect(fixture.componentInstance.availableTransitions()).toEqual([]);
    expect(fixture.componentInstance.canCancel()).toBe(false);
    expect(find('order-no-actions')).not.toBeNull();
  });

  it('shows the corrected shipping address alongside the billing snapshot to a read-only role', () => {
    setUp();
    signInWith(['orders.show'] as PermissionKey[]);
    render({
      addresses: [
        { ...checkoutAddressFields, id: 1, type: 'shipping' },
        { ...checkoutAddressFields, id: 2, type: 'billing' },
      ],
      effective_shipping_address: {
        ...checkoutAddressFields,
        address_line_1: 'Corrected street',
        address_line_2: null,
      },
    });

    const correctedShipping = find('order-address-1')?.textContent;
    expect(correctedShipping).toContain('Corrected street');
    expect(correctedShipping).not.toContain('Original apartment');
    expect(find('order-address-2')?.textContent).toContain('Original street');
    http.expectNone((r) => r.url === apiUrl('/orders/4/address-corrections'));
  });

  it('refreshes the shipping address in the overview after a successful correction', () => {
    setUp();
    signInAsOwner();
    const addresses = [{ ...checkoutAddressFields, id: 1, type: 'shipping' }];
    render({ addresses });
    expect(find('order-address-1')?.textContent).toContain('Original street');

    const addressUrl = apiUrl('/orders/4/address-corrections');
    const reductionsUrl = apiUrl('/orders/4/quantity-reductions');
    http.expectOne(addressUrl).flush(
      envelope({ editable: true, address: checkoutAddressFields, receipts: [], revision: 0 }),
    );
    http.expectOne(reductionsUrl).flush(
      envelope({ editable: false, lines: [], receipts: [], revision: 0 }),
    );
    const amendments: OrderAmendmentsComponent = fixture.debugElement.query(
      By.directive(OrderAmendmentsComponent),
    ).componentInstance;
    const correctedAddress = { ...checkoutAddressFields, address_line_1: 'Corrected street' };
    amendments.address = correctedAddress;
    amendments.addressReason = 'Confirmed with customer';
    amendments.correctAddress();
    http.expectOne({ url: addressUrl, method: 'POST' }).flush(envelope({ address: correctedAddress }));
    http.expectOne(apiUrl('/orders/4')).flush(
      envelope({ ...order(), addresses, effective_shipping_address: correctedAddress }),
    );
    http.expectOne(addressUrl).flush(
      envelope({ editable: true, address: correctedAddress, receipts: [], revision: 1 }),
    );
    http.expectOne(reductionsUrl).flush(
      envelope({ editable: false, lines: [], receipts: [], revision: 0 }),
    );
    fixture.detectChanges();

    expect(find('order-address-1')?.textContent).toContain('Corrected street');
  });

  /**
   * Money is rendered as received. The rows drop amounts that are absent or
   * zero, so an order without a coupon shows no coupon line.
   */
  it('omits zero-valued total rows and keeps the strings untouched', () => {
    setUp();
    signInAsOwner();
    render({ tax_total: '8.50', coupon_discount: '0.00' });

    const rows = fixture.componentInstance.totals();
    const keys = rows.map((row) => row.labelKey);
    expect(keys).toContain('orders.totals.tax');
    expect(keys).not.toContain('orders.totals.couponDiscount');
    expect(rows.find((row) => row.labelKey === 'orders.totals.tax')?.value).toBe('8.50');
  });

  /** Gift card and wallet credit change what is owed, so the split is shown. */
  it('shows a payable row only when it differs from the total', () => {
    setUp();
    signInAsOwner();
    render({ grand_total: '100.00', payable_total: '80.00', wallet_total: '20.00' });

    const keys = fixture.componentInstance.totals().map((row) => row.labelKey);
    expect(keys).toContain('orders.totals.wallet');
    expect(keys).toContain('orders.totals.payable');
  });

  it('posts a note as internal by default', () => {
    setUp();
    signInAsOwner();
    render();

    fixture.componentInstance.noteForm.controls.body.setValue('Called the customer');
    fixture.componentInstance.addNote();

    const body = http.expectOne((r) => r.url === apiUrl('/orders/4/notes') && r.method === 'POST')
      .request.body as Record<string, unknown>;
    expect(body['body']).toBe('Called the customer');
    expect(body['is_internal']).toBe(true);
  });

  it('shows only notes with content, most recent first', () => {
    setUp();
    signInAsOwner();
    render({
      legacy_note: 'Called the customer',
      notes: [
        { id: 1, body: 'Called the customer', is_internal: true, created_at: null },
        { id: 2, body: '  ', is_internal: false, created_at: null },
        { id: 3, body: 'Sent the tracking details', is_internal: false, created_at: null },
      ],
    });

    expect(fixture.componentInstance.notes().map((note) => note.id)).toEqual([3, 1]);
    expect(find('order-note-2')).toBeNull();
    expect(find('order-note-legacy')).toBeNull();
    expect(find('order-note-3')?.querySelector('time')).toBeNull();
  });

  it('shows a legacy note as one entry without visibility metadata', () => {
    setUp();
    signInAsOwner();
    render({ notes: 'Leave the package at reception.' });

    const entry = find('order-note-legacy');
    expect(entry?.textContent?.trim()).toBe('Leave the package at reception.');
    expect(find('order-notes-empty')).toBeNull();
  });

  it('does not post a whitespace-only note', () => {
    setUp();
    signInAsOwner();
    render();

    fixture.componentInstance.noteForm.controls.body.setValue('  ');
    fixture.componentInstance.addNote();

    http.expectNone((r) => r.method === 'POST');
    expect(fixture.componentInstance.noteError()).toBe('orders.notes.errors.required');
  });

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

const checkoutAddressFields: Omit<OrderAddress, 'id' | 'type'> = {
  first_name: 'Ada',
  last_name: null,
  phone: null,
  address_line_1: 'Original street',
  address_line_2: 'Original apartment',
  city: 'Cairo',
  state: null,
  country: 'Egypt',
  postal_code: null,
};

function order(): Order {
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
    user: { id: 5, name: 'Ada', email: 'ada@example.com', phone: null },
    items: [],
    addresses: [],
    status_history: [],
    notes: [],
    invoice_id: null,
    created_at: null,
    updated_at: null,
  };
}
