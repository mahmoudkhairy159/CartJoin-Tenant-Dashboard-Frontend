import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GiftCardPurchasesComponent } from './gift-card-purchases.component';

describe('GiftCardPurchasesComponent', () => {
  let http: HttpTestingController;
  let page: GiftCardPurchasesComponent;
  const data = (value: object) => ({ success: true, statusCode: 200, data: value });
  const offer = { name: 'First', currency_id: 1, amount: '20.00', status: 1 };
  const purchase = (id: string) => data({
    public_id: id, status: 'active', activated_at: '2026-01-01', can_decide_chargeback: false,
  });
  const get = (path: string) => http.expectOne(r => r.url === apiUrl('/' + path) && r.method === 'GET');
  const history = () => get('gift-card-purchases').flush(data({
    items: [], pagination: { current_page: 1, last_page: 1, total: 0, per_page: 10 },
  }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GiftCardPurchasesComponent],
      providers: [
        provideRouter([]), provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(), provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    page = TestBed.createComponent(GiftCardPurchasesComponent).componentInstance;
    get('gift-card-offers').flush(data([]));
    history();
  });
  afterEach(() => http.verify());

  it('only displays translated review reasons, including for future server codes', () => {
    expect(page.reviewLabel('chargeback-reported')).toBe('giftCardOps.reviewReasons.chargeback-reported');
    expect(page.reviewLabel('private-reason')).toBe('giftCardOps.reviewReasons.other');
  });

  it('cancels superseded detail and page requests and hides the old selection while loading', () => {
    page.openPurchase('A');
    const older = get('gift-card-purchases/A');
    page.openPurchase('B');
    get('gift-card-purchases/B').flush(purchase('B'));
    expect(older.cancelled).toBe(true);
    expect(page.selectedPurchase()?.public_id).toBe('B');
    page.openPurchase('C');
    expect(page.selectedPurchase()).toBeUndefined();
    get('gift-card-purchases/C').flush(purchase('C'));
    page.loadPurchases(2);
    const previous = get('gift-card-purchases');
    page.loadPurchases(1);
    history();
    expect(previous.cancelled).toBe(true);
  });

  it('submits an offer once and preserves a different draft during completion', () => {
    page.editOffer();
    page.draft.set(offer);
    page.saveOffer();
    page.saveOffer();
    const save = http.expectOne({ method: 'POST', url: apiUrl('/gift-card-offers') });
    expect(save.request.body).toEqual(offer);
    page.setField('name', 'Accidental edit');
    expect(page.draft()).toEqual(offer);
    page.editOffer();
    page.setField('name', 'Second');
    save.flush(data(offer));
    get('gift-card-offers').flush(data([offer]));
    expect(page.draft()?.name).toBe('Second');
    expect(page.busy()).toBe(false);
  });

  it('keeps the current selection and notes after another purchase is reported', () => {
    page.openPurchase('A');
    get('gift-card-purchases/A').flush(purchase('A'));
    page.providerReference.set(' ref ');
    page.reason.set(' review ');
    page.reportChargeback();
    page.reportChargeback();
    const save = http.expectOne({ method: 'POST', url: apiUrl('/gift-card-purchases/A/chargeback-review') });
    expect(save.request.body).toEqual({ evidence_reference: 'ref', reason: 'review' });
    page.openPurchase('B');
    get('gift-card-purchases/B').flush(purchase('B'));
    page.reason.set('B notes');
    save.flush(data({ public_id: 'A', status: 'review' }));
    history();
    expect(page.selectedPurchase()?.public_id).toBe('B');
    expect(page.reason()).toBe('B notes');
  });

  it('releases a failed chargeback decision for retry without duplicating the write', () => {
    page.openPurchase('A');
    get('gift-card-purchases/A').flush(data({ public_id: 'A', status: 'review', can_decide_chargeback: true }));
    page.reason.set(' verified ');
    page.decision.set('confirm');
    page.decideChargeback();
    page.decideChargeback();
    const request = { method: 'POST', url: apiUrl('/gift-card-purchases/A/chargeback-decision') };
    http.expectOne(request).flush({ message: 'Retry' }, { status: 503, statusText: 'Unavailable' });
    expect(page.busy()).toBe(false);
    expect(page.reason()).toBe(' verified ');
    page.decideChargeback();
    http.expectOne(request).flush(data({ public_id: 'A', status: 'reversed' }));
    history();
    expect(page.reason()).toBe('');
    expect(page.decision()).toBe('');
  });
  it('keeps failures local and clears only the retried request', () => {
    page.loadOffers();
    page.loadPurchases();
    for (const path of ['gift-card-offers', 'gift-card-purchases']) {
      get(path).flush({ message: 'Retry' }, { status: 503, statusText: 'Unavailable' });
    }
    expect(page.offerError()).toBeTruthy();
    expect(page.historyError()).toBeTruthy();
    page.loadPurchases();
    history();
    expect(page.historyError()).toBe('');
    expect(page.offerError()).toBeTruthy();
    page.loadOffers();
    get('gift-card-offers').flush(data([]));
    expect(page.offerError()).toBe('');
  });
});
