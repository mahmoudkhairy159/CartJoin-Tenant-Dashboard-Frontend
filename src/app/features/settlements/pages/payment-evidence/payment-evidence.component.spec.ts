import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentEvidenceComponent } from './payment-evidence.component';

describe('PaymentEvidenceComponent', () => {
  it('queues the original source reference and prevents the submitter from reviewing it', async () => {
    const entry = { id: 17, can_review: false, reference: 'case:debit' };
    const api = {
      get: vi.fn(() => of({ items: [entry], pagination: { total: 1, current_page: 1, per_page: 20, last_page: 1, from: 1, to: 1 } })),
      post: vi.fn(() => of(entry)),
    };
    await TestBed.configureTestingModule({
      imports: [PaymentEvidenceComponent],
      providers: [provideTranslateStub(), { provide: ApiClient, useValue: api }],
    }).compileComponents();
    const component = TestBed.createComponent(PaymentEvidenceComponent).componentInstance;
    component.form.setValue({
      kind: 1, order_id: '9', payment_id: '13', reference: 'case:debit', case_reference: 'case-123',
      provider_transaction_reference: 'processor-1', reverses_id: '', refund_id: '', evidence_sha256: 'a'.repeat(64),
      effective_at: '2026-11-20T10:25', amount: '20.45', movement_reference: '', movement_amount: '', seller_principal: '',
    });
    component.submit();
    expect(api.post).toHaveBeenCalledWith('settlement-payment-evidence', {
      kind: 1, order_id: 9, payment_id: 13, reference: 'case:debit', case_reference: 'case-123',
      provider_transaction_reference: 'processor-1', evidence_sha256: 'a'.repeat(64),
      effective_at: '2026-11-20T10:25:00Z', amount: '20.45',
    });
    component.note.setValue('Compared the original processor statement.');
    component.review(true);
    expect(api.post).toHaveBeenCalledTimes(1);

    component.select({ ...component.selected()!, can_review: true });
    component.note.setValue('Compared the original processor statement.');
    component.review(true);
    expect(api.post).toHaveBeenCalledWith('settlement-payment-evidence/17/review', {
      approved: true, note: 'Compared the original processor statement.',
    });
  });
});
