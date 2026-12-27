import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { type Mock } from 'vitest';

import { Order, OrderItem } from '@domain/models/order.model';
import { Refund, RefundPreview } from '@domain/models/payment.model';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../../payments/services/payments-api.service';
import { OrderRefundComponent } from './order-refund.component';

type CreateRefundCall = [orderId: number, payload: { idempotency_key: string }];

describe('OrderRefundComponent', () => {
  let fixture: ComponentFixture<OrderRefundComponent>;
  let createRefund: Mock<
    (call: CreateRefundCall) => ReturnType<PaymentsApiService['createRefund']>
  >;

  function line(overrides: Partial<OrderItem> = {}): OrderItem {
    return {
      id: 11,
      order_id: 4,
      variant_id: null,
      product_id: null,
      product_name: 'Teapot',
      variant_name: null,
      sku: 'TEA-1',
      unit_price: '50.00',
      unit_discount: '0.00',
      tax_amount: '0.00',
      quantity: 3,
      line_total: '150.00',
      image_url: null,
      ...overrides,
    };
  }

  function order(): Order {
    return {
      id: 4,
      tenant_id: 1,
      user_id: 5,
      vendor_id: null,
      order_number: 'ORD-1',
      status: 'delivered' as Order['status'],
      status_label: 'Delivered',
      payment_status: 'paid' as Order['payment_status'],
      shipping_status: null,
      subtotal: '150.00',
      discount_total: '0.00',
      coupon_discount: '0.00',
      coupon_code: null,
      tax_total: '0.00',
      shipping_total: '0.00',
      grand_total: '150.00',
      payable_total: '150.00',
      gift_card_total: '0.00',
      wallet_total: '0.00',
      external_payment_due: '150.00',
      currency_id: 1,
      placed_at: null,
      items: [line()],
      addresses: [],
      status_history: [],
      notes: [],
      invoice_id: null,
      created_at: null,
      updated_at: null,
    };
  }

  function preview(overrides: Partial<RefundPreview> = {}): RefundPreview {
    return {
      total_refundable: '120.00',
      requested_amount: '500.00',
      lines: [
        {
          order_item_id: 11,
          refundable_balance: '120.00',
          refundable_quantity: 1,
          tax_ratio: '0',
        },
      ],
      legs: [
        {
          funding_rail: 1,
          destination: 1,
          payment_id: 9,
          amount: '120.00',
          kind: 'automatic',
          settles_manually: false,
          provider: 'paymob',
        },
      ],
      ...overrides,
    };
  }

  function setUp(): void {
    createRefund = vi.fn((): ReturnType<PaymentsApiService['createRefund']> =>
      throwError(() => ({ statusCode: 0, message: 'network down' })),
    );
    TestBed.configureTestingModule({
      imports: [OrderRefundComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CurrencyLookup, useValue: { codeFor: () => 'EGP' } },
        {
          provide: PaymentsApiService,
          useValue: {
            previewRefund: vi.fn(() => of(preview())),
            createRefund: (orderId: number, payload: { idempotency_key: string }) =>
              createRefund([orderId, payload]),
          },
        },
      ],
    });
    signInWith(['refunds.show', 'refunds.create']);
  }

  beforeEach(setUp);

  function render(): OrderRefundComponent {
    fixture = TestBed.createComponent(OrderRefundComponent);
    fixture.componentRef.setInput('order', order());
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function payloadOf(call: number): { idempotency_key: string } {
    const recorded = createRefund.mock.calls[call]?.[0];
    if (!recorded) {
      throw new Error(`createRefund was not called a ${call + 1}. time`);
    }
    return recorded[1];
  }

  it('rejects padded zero amounts before preview without rejecting a positive minor unit', () => {
    const component = render();
    component.quantities.set({ 11: 1 });
    const api = TestBed.inject(PaymentsApiService);

    for (const amount of ['0', '00', '00.0', '000.00', ' 00.00 ']) {
      component.amount.set(amount);
      component.preview();
    }
    expect(api.previewRefund).not.toHaveBeenCalled();

    component.amount.set('00.01');
    component.preview();
    expect(api.previewRefund).toHaveBeenCalledExactlyOnceWith(
      4,
      expect.objectContaining({ amount: '00.01' }),
    );
  });

  it('caps lines at the preview refundable quantity and refuses amounts above total refundable', () => {
    const component = render();
    component.quantities.set({ 11: 3 });
    component.amount.set('500.00');
    component.preview();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement;
    expect(input.getAttribute('max')).toBe('1');
    // Per-line refundable quantity and the server total are shown.
    expect(fixture.nativeElement.textContent).toContain('walletOps.refundableQuantity');
    expect(fixture.nativeElement.textContent).toContain('walletOps.totalRefundable');
    expect(fixture.nativeElement.textContent).toContain('120.00');
    // The requested 500 exceeds the 120.00 the server still allows.
    expect(component.confirmable()).toBe(false);
    const confirm = fixture.nativeElement.querySelector(
      '[data-testid="refund-confirm"]',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
  });

  it('shows the refundable values with the order currency and sends the trimmed reason', () => {
    const component = render();
    component.quantities.set({ 11: 1 });
    component.amount.set('120.00');
    component.reason.set('  Wrong size  ');
    component.preview();
    fixture.detectChanges();

    const api = TestBed.inject(PaymentsApiService);
    expect(api.previewRefund).toHaveBeenCalledWith(4, {
      amount: '120.00',
      method: 'gateway',
      reason: 'Wrong size',
      lines: [{ order_item_id: 11, quantity: 1 }],
    });
    expect(fixture.nativeElement.textContent).toContain('120.00 EGP');
    expect(component.confirmable()).toBe(true);
  });

  it('reuses one idempotency key across retries of the same submission', () => {
    const refund: Refund = {
      id: 77,
      tenant_id: 1,
      order_id: 4,
      payment_id: 9,
      amount: '120.00',
      currency_id: 1,
      status: 2,
      status_label: null,
      destination: 1,
      destination_label: null,
      reason: null,
      provider_refund_id: null,
      initiated_by: null,
      settled_at: null,
      settled_by: null,
      failure_reason: null,
      withdrawn_at: null,
      withdrawn_by: null,
      created_at: null,
      updated_at: null,
    };
    const component = render();
    fillAndPreview(component);

    // First attempt fails.
    component.issue();
    const firstKey = payloadOf(0).idempotency_key;
    expect(firstKey).toMatch(/[\w-]{10,}/);

    // A retry of the same payload carries the SAME key.
    component.issue();
    expect(payloadOf(1).idempotency_key).toBe(firstKey);

    // The retry succeeds: the attempt is closed and the form resets.
    createRefund.mockReturnValueOnce(of([refund]));
    component.issue();
    expect(component.amount()).toBe('');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('returns.refund.success');
  });

  it('generates a fresh key when the payload changes between attempts', () => {
    const component = render();
    fillAndPreview(component);

    component.issue();
    const firstKey = payloadOf(0).idempotency_key;

    // An edit invalidates the quote; the next preview+issue is a new attempt.
    component.amount.set('100.00');
    component.preview();
    component.issue();
    expect(payloadOf(1).idempotency_key).not.toBe(firstKey);
  });

  it('keeps the server refundable cap after an edit clears the quote', () => {
    const component = render();
    component.quantities.set({ 11: 1 });
    component.amount.set('120.00');
    component.preview();
    fixture.detectChanges();

    // Editing after the preview drops only the confirmable quote.
    component.quantity(11, 3);
    fixture.detectChanges();

    // The cap stays at the server's refundable quantity, not the ordered 3.
    expect(component.refundableQuantity(11)).toBe(1);
    expect(component.maxFor({ id: 11, quantity: 3 })).toBe(1);
    expect(component.valid()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('walletOps.refundableQuantity');
    // And the stale quote is no longer confirmable.
    expect(component.quote()).toBeNull();
    expect(component.confirmable()).toBe(false);
  });

  it('blocks a valid quantity whose amount exceeds total_refundable', () => {
    const component = render();
    component.quantities.set({ 11: 1 });
    component.amount.set('500.00');
    component.preview();
    fixture.detectChanges();

    expect(component.valid()).toBe(true);
    expect(component.confirmable()).toBe(false);
    const confirm = fixture.nativeElement.querySelector(
      '[data-testid="refund-confirm"]',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
  });

  it('allows a valid quantity whose amount is within total_refundable', () => {
    const component = render();
    component.quantities.set({ 11: 1 });
    component.amount.set('119.99');
    component.preview();
    fixture.detectChanges();

    expect(component.valid()).toBe(true);
    expect(component.confirmable()).toBe(true);
    const confirm = fixture.nativeElement.querySelector(
      '[data-testid="refund-confirm"]',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(false);
  });

  function fillAndPreview(component: OrderRefundComponent): void {
    component.quantities.set({ 11: 1 });
    component.amount.set('120.00');
    component.preview();
  }
});
