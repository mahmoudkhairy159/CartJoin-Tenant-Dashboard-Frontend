import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Payment } from '@domain/models/payment.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import { PaymentListComponent } from './payment-list.component';

describe('Tenant order payment trace', () => {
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
    const queryParamMap = convertToParamMap({});
    await TestBed.configureTestingModule({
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
    }).compileComponents();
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
});
