import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Payment } from '@domain/models/payment.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import { awaitsManualCapture, canApproveManualCapture } from '../payment-views';
import { PaymentListComponent } from './payment-list.component';

function codPayment(status: string | null): Payment {
  return {
    id: 41,
    tenant_id: 1,
    order_id: 12,
    payment_intent_id: 19,
    provider: 'cod',
    provider_transaction_id: null,
    amount: '250.00',
    currency_id: 1,
    currency: { id: 1, name: 'Pound', code: 'EGP', symbol: '£' },
    status,
    refunded_amount: '0.00',
    paid_at: null,
    refunded_at: null,
    metadata: null,
    has_proof: false,
    order: { id: 12, order_number: 'ORD-12', user_id: 5 },
    created_at: null,
    updated_at: null,
  };
}

describe('awaitsManualCapture', () => {
  it('covers bank-transfer pending_approval and COD awaiting_confirmation, nothing else', () => {
    expect(awaitsManualCapture(codPayment('pending_approval'))).toBe(true);
    expect(awaitsManualCapture(codPayment('awaiting_confirmation'))).toBe(true);
    expect(awaitsManualCapture(codPayment('paid'))).toBe(false);
    expect(awaitsManualCapture(codPayment('pending'))).toBe(false);
    expect(awaitsManualCapture(codPayment('expired'))).toBe(false);
    expect(awaitsManualCapture(codPayment(null))).toBe(false);
  });

  it('requires submitted proof before approving a bank transfer', () => {
    const bankTransfer = { ...codPayment('awaiting_confirmation'), provider: 'bank_transfer', has_proof: true };
    expect(awaitsManualCapture(bankTransfer)).toBe(true);
    expect(canApproveManualCapture(bankTransfer)).toBe(false);
    expect(canApproveManualCapture({ ...bankTransfer, status: 'pending_approval' })).toBe(true);
    expect(canApproveManualCapture({ ...bankTransfer, status: 'pending_approval', has_proof: false })).toBe(false);
  });
});

describe('Tenant order payment trace', () => {
  function configure(listPayments: ReturnType<typeof vi.fn>): void {
    const queryParamMap = convertToParamMap({});
    TestBed.configureTestingModule({
      imports: [PaymentListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RELATED_LIST_SCOPE, useValue: { orderId: 12 } },
        { provide: PaymentsApiService, useValue: { listPayments } },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(queryParamMap), snapshot: { queryParamMap } },
        },
      ],
    });
  }

  it('renders one invoice payment with its distinct total and allocation for the exact order', async () => {
    const row: Payment = {
      id: 41,
      tenant_id: 1,
      order_id: null,
      payment_intent_id: 19,
      provider: 'paymob',
      provider_transaction_id: null,
      amount: '100.00',
      order_payment: {
        scope: 'allocated_invoice',
        invoice_total: '125.00',
        invoice_amount: '100.00',
        order_amount: '35.00',
      },
      currency_id: null,
      status: 'paid',
      refunded_amount: '0.00',
      paid_at: null,
      refunded_at: null,
      metadata: null,
      has_proof: false,
      created_at: null,
      updated_at: null,
    };
    const listPayments = vi.fn(() =>
      of({
        items: [row],
        pagination: { current_page: 1, last_page: 1, per_page: 15, total: 1, from: 1, to: 1 },
      }),
    );
    configure(listPayments);
    signInWith(['payments.show']);
    const fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(listPayments).toHaveBeenCalledWith(expect.objectContaining({ orderId: 12 }));
    const cells = host.querySelectorAll('td.mat-column-amount');
    expect(cells).toHaveLength(1);
    const amount = cells[0]?.textContent;
    expect(amount).toContain('payments.orderContext.invoiceTotal');
    expect(amount).toContain('125.00');
    expect(amount).toContain('payments.orderContext.invoiceAmount');
    expect(amount).toContain('100.00');
    expect(amount).toContain('payments.orderContext.allocatedAmount');
    expect(amount).toContain('35.00');
    const historyHref = 'a[href="/marketplace-operations/reconciliation/payment/41"]';
    expect(host.querySelector(historyHref)).toBeNull();
    signInWith(['payments.show', 'payment-reconciliation.show']);
    fixture.detectChanges();
    expect(host.querySelector(historyHref)).not.toBeNull();
  });

  it('offers Approve and Reject for a COD payment in awaiting_confirmation, without proof logic', async () => {
    const row = codPayment('awaiting_confirmation');
    const listPayments = vi.fn(() =>
      of({
        items: [row],
        pagination: { current_page: 1, last_page: 1, per_page: 15, total: 1, from: 1, to: 1 },
      }),
    );
    configure(listPayments);
    signInWith(['payments.show', 'payments.capture.confirm']);
    const fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    // The COD row gets the two capture actions…
    expect(host.querySelector('[data-testid="payment-approve-41"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="payment-reject-41"]')).not.toBeNull();
    // …but no proof viewing: a COD payment never has a proof file.
    expect(host.querySelector('[data-testid="payment-proof-41"]')).toBeNull();

    // Without the capture key the actions stay hidden.
    signInWith(['payments.show']);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="payment-approve-41"]')).toBeNull();
  });

  it('opens the rejection form and submits its reason for the selected payment', () => {
    const row = codPayment('pending_approval');
    const listPayments = vi.fn(() => of({
      items: [row],
      pagination: { current_page: 1, last_page: 1, per_page: 15, total: 1, from: 1, to: 1 },
    }));
    const rejectPayment = vi.fn(() => of(row));
    configure(listPayments);
    TestBed.overrideProvider(PaymentsApiService, { useValue: { listPayments, rejectPayment } });
    signInWith(['payments.show', 'payments.capture.confirm']);
    const fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    (host.querySelector('[data-testid="payment-reject-41"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const reason = host.querySelector('[data-testid="payment-reject-reason-41"]') as HTMLTextAreaElement;
    expect(reason).not.toBeNull();
    reason.value = 'The transfer receipt does not match the order.';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    (host.querySelector('[data-testid="payment-reject-confirm-41"]') as HTMLButtonElement).click();
    expect(rejectPayment).toHaveBeenCalledWith(41, { reason: reason.value }, expect.anything());
  });
});
