import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { WalletAdjustmentDirection } from '@domain/enums/wallet-adjustment-direction';
import { WalletAdjustmentStatus } from '@domain/enums/wallet-adjustment-status';
import { WalletAdjustment } from '@domain/models/wallet.model';
import { WalletAdjustmentListComponent } from './wallet-adjustment-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const UUID = '3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f607';
const TENANT_ADMIN_CLASS = 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin';

describe('WalletAdjustmentListComponent', () => {
  let fixture: ComponentFixture<WalletAdjustmentListComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [WalletAdjustmentListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen hides is the domain
    // rule and not a missing permission.
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(WalletAdjustmentListComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/wallet/adjustments') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: { items: [pending()], pagination: { current_page: 1, last_page: 1, total: 1 } },
      });
    fixture.detectChanges();
  }

  it('requests the queue with no sort and no tenant scope', () => {
    setUp();
    fixture = TestBed.createComponent(WalletAdjustmentListComponent);
    fixture.detectChanges();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/wallet/adjustments') && r.method === 'GET',
    );
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.params.get('per_page')).toBe('15');
    request.flush(emptyPage());
  });

  /** Rows here are raw models, so the enums are bare integers. */
  it('reads a direction that arrives as an integer, not an object', () => {
    setUp();
    render();

    expect(fixture.componentInstance.isDebit(pending() as WalletAdjustment)).toBe(false);
    expect(
      fixture.componentInstance.isDebit(
        pending({ direction: WalletAdjustmentDirection.DEBIT }) as WalletAdjustment,
      ),
    ).toBe(true);
  });

  /** The maker may never be the checker; the service refuses it with a 403. */
  it('hides the decision controls on the signed-in admin’s own request', () => {
    setUp();
    render();

    const own = pending({
      requested_by_id: 1,
      requested_by_type: TENANT_ADMIN_CLASS,
    }) as WalletAdjustment;
    const other = pending({
      requested_by_id: 2,
      requested_by_type: TENANT_ADMIN_CLASS,
    }) as WalletAdjustment;

    expect(fixture.componentInstance.canDecide(own)).toBe(false);
    expect(fixture.componentInstance.canDecide(other)).toBe(true);
  });

  it('offers no decision on a request that is no longer pending', () => {
    setUp();
    render();

    expect(
      fixture.componentInstance.canDecide(
        pending({ status: WalletAdjustmentStatus.POSTED }) as WalletAdjustment,
      ),
    ).toBe(false);
  });

  /** A wallet decision carries a note and nothing else — no password step-up. */
  it('sends only the decision note', () => {
    setUp();
    render();

    const row = pending() as WalletAdjustment;
    fixture.componentInstance.startDecision(row, 'approve');
    fixture.componentInstance.decisionForm.setValue({ decision_note: 'Verified' });
    fixture.componentInstance.submitDecision();

    const request = http.expectOne(
      (r) => r.url === apiUrl(`/wallet/adjustments/${UUID}/approve`) && r.method === 'POST',
    );
    expect(request.request.body).toEqual({ decision_note: 'Verified' });

    request.flush({ success: true, statusCode: 200, data: { adjustment: pending() } });
    fixture.detectChanges();
    expect(fixture.componentInstance.decision()).toBeNull();

    http.expectOne((r) => r.url === apiUrl('/wallet/adjustments')).flush(emptyPage());
  });

  /** 403 here is the self-approval guard, not a missing permission. */
  it('shows the server’s refusal without closing the form', () => {
    setUp();
    render();

    const row = pending() as WalletAdjustment;
    fixture.componentInstance.startDecision(row, 'reject');
    fixture.componentInstance.decisionForm.setValue({ decision_note: 'No evidence' });
    fixture.componentInstance.submitDecision();

    http
      .expectOne((r) => r.url === apiUrl(`/wallet/adjustments/${UUID}/reject`))
      .flush(
        {
          message: 'You cannot decide your own request.',
          errors: ['wallet-self-approval-forbidden'],
        },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(fixture.componentInstance.decisionError()).toBe('You cannot decide your own request.');
    expect(fixture.componentInstance.decision()?.row.public_id).toBe(UUID);
  });
});

function pending(overrides: Partial<WalletAdjustment> = {}): Partial<WalletAdjustment> {
  return {
    id: 4,
    public_id: UUID,
    wallet_account_id: 9,
    currency_id: 1,
    direction: WalletAdjustmentDirection.CREDIT,
    amount: '25.00',
    status: WalletAdjustmentStatus.PENDING,
    reason_code: 'GOODWILL',
    note: 'Late delivery',
    decision_note: null,
    requested_by_type: TENANT_ADMIN_CLASS,
    requested_by_id: 2,
    decided_by_type: null,
    decided_by_id: null,
    requested_at: '2026-09-01T10:00:00.000000Z',
    decided_at: null,
    posted_at: null,
    failure_code: null,
    wallet_account: { public_id: 'account-uuid', user: { id: 7, name: 'Dana' } },
    ...overrides,
  };
}

function emptyPage() {
  return {
    success: true,
    statusCode: 200,
    data: { items: [], pagination: { current_page: 1, last_page: 1, total: 0 } },
  };
}
