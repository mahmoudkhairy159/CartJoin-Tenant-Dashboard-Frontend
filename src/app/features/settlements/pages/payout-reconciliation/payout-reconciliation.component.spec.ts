import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutReconciliationComponent } from './payout-reconciliation.component';

describe('PayoutReconciliationComponent', () => {
  it('loads exceptions and posts an independently reviewed return with its current version', async () => {
    const entry = {
      id: 51, status_key: 'returned', type: 'return', amount: '5.00', currency_code: 'EUR',
      status_label: 'Returned', transfer_reference: 'RETURN-51', findings: [],
      acknowledged_at: null, classification_version: 'v1', candidate_payout_id: 7,
    };
    const page = { items: [entry], pagination: { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 } };
    const api = {
      get: vi.fn((path: string) => of(path.endsWith('/51') ? { entry, reviews: [], return_posting: null } : page)),
      post: vi.fn(() => of({ id: 29, amount: '5.00' })),
    };
    await TestBed.configureTestingModule({
      imports: [PayoutReconciliationComponent],
      providers: [provideTranslateStub(), { provide: ApiClient, useValue: api }],
    }).compileComponents();
    const fixture = TestBed.createComponent(PayoutReconciliationComponent);
    const component = fixture.componentInstance;

    component.showCase(51);
    expect(component.canPostReturn()).toBe(true);
    component.reason.set('Verified bank return');
    component.review('post-return');

    expect(api.post).toHaveBeenCalledWith('payout-reconciliation/entries/51/post-return', {
      classification_version: 'v1', reason: 'Verified bank return',
    });
    expect(component.reason()).toBe('');
    expect(api.get).toHaveBeenCalledWith('payout-reconciliation/exceptions', expect.anything());
  });
});
