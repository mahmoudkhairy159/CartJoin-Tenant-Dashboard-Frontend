import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { RefundStatus } from '@domain/enums/refund-status';
import { SELECTABLE_GATEWAY_PROVIDERS, canSettleOrWithdraw } from '@domain/models/payment.model';
import { PaymentsApiService, newIdempotencyKey } from './payments-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('PaymentsApiService', () => {
  let service: PaymentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PaymentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the three resource paths', () => {
    service.listPayments().subscribe();
    expectOne('/payments', 'GET').flush(page());

    service.listGateways().subscribe();
    expectOne('/payment-gateways', 'GET').flush(page());

    service.listRefunds().subscribe();
    expectOne('/refunds', 'GET').flush(page());
  });

  /** The approval carries no arguments; the rejection carries a reason. */
  it('approves with an empty body and rejects with a reason', () => {
    service.approvePayment(3).subscribe();
    const approve = expectOne('/payments/3/approve', 'POST');
    expect(approve.request.body).toEqual({});
    approve.flush(envelope(payment()));

    service.rejectPayment(3, { reason: 'No funds received' }).subscribe();
    const reject = expectOne('/payments/3/reject', 'POST');
    expect(reject.request.body).toEqual({ reason: 'No funds received' });
    reject.flush(envelope(payment()));
  });

  /**
   * The proof must be fetched, not linked: the bearer token is added by an
   * interceptor, so a plain browser navigation would arrive without it.
   */
  it('fetches the proof as a blob through the API client', () => {
    service.proof(3).subscribe();

    const request = expectOne('/payments/3/proof', 'GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });

  /** Sending the key at all is a 422, even with the unchanged value. */
  it('strips provider from a gateway update', () => {
    service
      .updateGateway(4, {
        label: 'Card',
        provider: PaymentGatewayProvider.PAYMOB,
      } as never)
      .subscribe();

    const body = expectOne('/payment-gateways/4', 'PUT').request.body as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('provider');
    expect(body['label']).toBe('Card');
  });

  it('sends the provider on create, where it is required', () => {
    service
      .createGateway({
        provider: PaymentGatewayProvider.BANK_TRANSFER,
        label: 'Bank transfer',
        is_active: true,
      })
      .subscribe();

    const body = expectOne('/payment-gateways', 'POST').request.body as Record<string, unknown>;
    expect(body['provider']).toBe(PaymentGatewayProvider.BANK_TRANSFER);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** `system_credit` is a payment provider but never a configurable gateway. */
  it('excludes system credit from the selectable providers', () => {
    expect(SELECTABLE_GATEWAY_PROVIDERS).not.toContain(PaymentGatewayProvider.SYSTEM_CREDIT);
    expect(SELECTABLE_GATEWAY_PROVIDERS).toContain(PaymentGatewayProvider.COD);
    expect(SELECTABLE_GATEWAY_PROVIDERS).toHaveLength(3);
  });

  it('raises a refund against the order, not the refunds collection', () => {
    service.createRefund(7, { lines: [{ order_item_id: 11 }], amount: '25.00' }).subscribe();

    expectOne('/orders/7/refunds', 'POST').flush(envelope([refund()]), {
      status: 201,
      statusText: 'Created',
    });
  });

  /**
   * Without a key, a double submission refunds twice. The service supplies one
   * when the caller does not.
   */
  it('always sends an idempotency key on a refund', () => {
    service.createRefund(7, { lines: [{ order_item_id: 11 }], amount: '25.00' }).subscribe();

    const body = expectOne('/orders/7/refunds', 'POST').request.body as Record<string, unknown>;
    expect(typeof body['idempotency_key']).toBe('string');
    expect((body['idempotency_key'] as string).length).toBeGreaterThan(0);
  });

  it('keeps a caller-supplied idempotency key', () => {
    service
      .createRefund(7, {
        lines: [{ order_item_id: 11 }],
        amount: '25.00',
        idempotency_key: 'fixed-key',
      })
      .subscribe();

    const body = expectOne('/orders/7/refunds', 'POST').request.body as Record<string, unknown>;
    expect(body['idempotency_key']).toBe('fixed-key');
  });

  /** Amounts are decimal strings end to end; no float touches money. */
  it('sends the refund amount as a string', () => {
    service.previewRefund(7, { lines: [{ order_item_id: 11 }], amount: '25.50' }).subscribe();

    const body = expectOne('/orders/7/refunds/preview', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['amount']).toBe('25.50');
    expect(typeof body['amount']).toBe('string');
  });

  it('settles and withdraws on their own routes', () => {
    service
      .settleRefund(9, { settlement_reference: 'TRX-9', comment: 'Sent by bank transfer' })
      .subscribe();
    const settle = expectOne('/refunds/9/settle', 'POST');
    const body = settle.request.body as Record<string, unknown>;
    expect(body['settlement_reference']).toBe('TRX-9');
    expect(body['comment']).toBe('Sent by bank transfer');
    settle.flush(envelope(refund()));

    service.withdrawRefund(9, { reason: 'Customer changed their mind' }).subscribe();
    expectOne('/refunds/9/withdraw', 'POST').flush(envelope(refund()));
  });

  /** An attached proof switches the settle to multipart; the browser sets the boundary. */
  it('sends the settle as multipart when a proof file is attached', () => {
    const proof = new File(['proof'], 'receipt.pdf', { type: 'application/pdf' });
    service.settleRefund(9, { settlement_reference: 'TRX-9', proof }).subscribe();

    const settle = expectOne('/refunds/9/settle', 'POST');
    const body = settle.request.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('settlement_reference')).toBe('TRX-9');
    expect(body.get('proof')).toBe(proof);
    expect(settle.request.headers.get('Content-Type')).toBeNull();
    settle.flush(envelope(refund()));
  });

  it('asks the gateway to verify a pending refund', () => {
    service.verifyRefund(9).subscribe();
    expectOne('/refunds/9/verify', 'POST').flush(envelope(refund()));
  });

  it('sends only the whitelisted filters', () => {
    service
      .listPayments({ status: PaymentPaymentStatus.PENDING_APPROVAL, orderId: 7, paymentId: 22 })
      .subscribe();

    const request = expectOne('/payments', 'GET');
    expect(request.request.params.get('status')).toBe(PaymentPaymentStatus.PENDING_APPROVAL);
    expect(request.request.params.get('orderId')).toBe('7');
    expect(request.request.params.get('paymentId')).toBe('22');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('refund settlement guard', () => {
  /**
   * The service locks the row and re-checks, so offering the actions from any
   * other status would only produce a 422.
   */
  it('allows settling only from manual pending', () => {
    expect(canSettleOrWithdraw(RefundStatus.MANUAL_PENDING)).toBe(true);
    expect(canSettleOrWithdraw(RefundStatus.PENDING)).toBe(false);
    expect(canSettleOrWithdraw(RefundStatus.SUCCEEDED)).toBe(false);
    expect(canSettleOrWithdraw(RefundStatus.FAILED)).toBe(false);
    expect(canSettleOrWithdraw(null)).toBe(false);
  });
});

describe('newIdempotencyKey', () => {
  it('gives a different key each time', () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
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

function payment() {
  return {
    id: 3,
    tenant_id: 1,
    order_id: 7,
    payment_intent_id: null,
    provider: PaymentGatewayProvider.BANK_TRANSFER,
    provider_transaction_id: null,
    amount: '100.00',
    currency_id: 1,
    status: PaymentPaymentStatus.PENDING_APPROVAL,
    refunded_amount: '0.00',
    paid_at: null,
    refunded_at: null,
    metadata: null,
    has_proof: true,
    created_at: null,
    updated_at: null,
  };
}

function refund() {
  return {
    id: 9,
    tenant_id: 1,
    order_id: 7,
    payment_id: 3,
    amount: '25.00',
    currency_id: 1,
    status: RefundStatus.MANUAL_PENDING,
    status_label: 'Manual pending',
    destination: null,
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
}
