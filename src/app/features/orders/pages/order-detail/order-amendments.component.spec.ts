import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { BuyerChangeRequest } from '../../models/order-servicing.models';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith, tenantAdminWithPermissions } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrderAmendmentsComponent } from './order-amendments.component';

const initialRequest: BuyerChangeRequest = {
  id: 17,
  order_item_id: 22,
  quantity: 2,
  reason: 'I selected the wrong quantity.',
  decision: 'pending',
  revision: 1,
  review_reason: null,
  created_at: '2026-11-19T12:00:00Z',
  reviewed_at: null,
  amendment: null,
};

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

describe('OrderAmendments buyer request review', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<OrderAmendmentsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderAmendmentsComponent],
      providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting(), provideTranslateStub()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render() {
    fixture = TestBed.createComponent(OrderAmendmentsComponent);
    fixture.componentRef.setInput('orderId', 8);
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();
  }

  function flushProducer(orderId = 8): void {
    http.expectOne({ url: apiUrl(`/orders/${orderId}/address-corrections`), method: 'GET' })
      .flush(envelope({ editable: false, address: null, receipts: [], revision: 0 }));
    http.expectOne({ url: apiUrl(`/orders/${orderId}/quantity-reductions`), method: 'GET' })
      .flush(envelope({ editable: false, lines: [], receipts: [], revision: 0 }));
  }

  function requestList(orderId = 8) {
    return http.expectOne({ url: apiUrl(`/orders/${orderId}/buyer-change-requests?page=1`), method: 'GET' });
  }

  function flushRequests(items: BuyerChangeRequest[], orderId = 8): void {
    requestList(orderId).flush(envelope({ items, pagination: { current_page: 1, last_page: 1, per_page: 15, total: items.length } }));
    fixture.detectChanges();
  }

  function reviewCommand() {
    return http.expectOne({ url: apiUrl('/orders/8/buyer-change-requests/17/review'), method: 'POST' });
  }

  function element(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  it('uses existing amendment authorization for reads and review actions', () => {
    signInWith([ORDER_PERMISSIONS.show]);
    render();
    fixture.componentInstance.reviewBuyerRequest(17, 'approve');
    http.expectNone((request) => request.url.includes('buyer-change-requests'));
    expect(element('buyer-review-approve')).toBeNull();
  });

  it('approves the retained revision and shows distinct decision, execution and mixed refund progress', () => {
    signInWith([ORDER_PERMISSIONS.amend]);
    render();
    flushProducer();
    flushRequests([initialRequest]);

    expect(element('buyer-change-request-17')?.textContent).toContain('I selected the wrong quantity.');
    element('buyer-review-approve')?.click();
    const request = reviewCommand();
    expect(request.request.body).toEqual({ decision: 'approve', revision: 1 });
    const reviewed: BuyerChangeRequest = {
      ...initialRequest,
      decision: 'approved',
      revision: 2,
      amendment: { id: 12, status: 'pending', refund_status: 'partial', refund_counts: { total: 2, settled: 1, failed: 0 } },
    };
    request.flush(envelope(reviewed));
    flushProducer();
    flushRequests([reviewed]);

    expect(element('buyer-review-approve')).toBeNull();
    expect(element('buyer-review-decision')?.textContent).toContain('orderAmendments.buyer.decision.approved');
    expect(element('buyer-review-amendment')?.textContent).toContain('orderAmendments.buyer.execution.pending');
    expect(element('buyer-review-refund')?.textContent).toContain('orderAmendments.buyer.money.partial');
  });

  it('explains a conflict, refreshes the saved revision and asks for a new staff decision', () => {
    signInWith([ORDER_PERMISSIONS.amend]);
    render();
    flushProducer();
    flushRequests([initialRequest]);

    fixture.componentInstance.reviewBuyerRequest(17, 'decline');
    http.expectNone((request) => request.method === 'POST');
    fixture.componentInstance.buyerReviewReasons[17] = '  Buyer no longer wants the change.  ';
    fixture.componentInstance.reviewBuyerRequest(17, 'decline');
    const oldDecision = reviewCommand();
    expect(oldDecision.request.body).toEqual({ decision: 'decline', revision: 1, reason: 'Buyer no longer wants the change.' });
    oldDecision.flush({ message: 'This request changed. Refresh and review it again.' }, { status: 409, statusText: 'Conflict' });
    flushProducer();
    flushRequests([{ ...initialRequest, revision: 2 }]);

    expect(element('buyer-review-error')?.textContent).toContain('This request changed. Refresh and review it again.');
    http.expectNone((request) => request.method === 'POST');
    fixture.componentInstance.reviewBuyerRequest(17, 'decline');
    const currentDecision = reviewCommand();
    expect(currentDecision.request.body.revision).toBe(2);
    const declined: BuyerChangeRequest = { ...initialRequest, decision: 'declined', revision: 3 };
    currentDecision.flush(envelope(declined));
    flushRequests([declined]);
    expect(element('buyer-review-amendment')).toBeNull();
  });

  it('cancels old order and workspace reads and clears the old reason', () => {
    const session = signInWith([ORDER_PERMISSIONS.amend]);
    render();
    flushProducer();
    flushRequests([initialRequest]);
    fixture.componentInstance.buyerReviewReasons[17] = 'The old workspace reason';
    fixture.componentInstance.loadBuyerRequests();
    const old = requestList();

    session.setTenantAdmin({ ...tenantAdminWithPermissions([ORDER_PERMISSIONS.amend]), tenant_id: 2 });
    fixture.componentRef.setInput('orderId', 9);
    fixture.detectChanges();
    expect(old.cancelled).toBe(true);
    expect(fixture.componentInstance.buyerReviewReasons).toEqual({});
    expect(element('buyer-change-request-17')).toBeNull();
    flushProducer(9);
    flushRequests([], 9);
  });
});
