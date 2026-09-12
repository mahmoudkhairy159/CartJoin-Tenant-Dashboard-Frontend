import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { LoyaltyAdjustmentStatus } from '@domain/enums/loyalty-adjustment-status';
import { LoyaltyAdjustment } from '@domain/models/loyalty.model';
import { LoyaltyAdjustmentListComponent } from './loyalty-adjustment-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('LoyaltyAdjustmentListComponent', () => {
  let fixture: ComponentFixture<LoyaltyAdjustmentListComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [LoyaltyAdjustmentListComponent],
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

  function render(rows: readonly Partial<LoyaltyAdjustment>[] = [pending()]): void {
    fixture = TestBed.createComponent(LoyaltyAdjustmentListComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/loyalty/adjustments') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: { items: rows, pagination: { current_page: 1, last_page: 1, total: rows.length } },
      });
    fixture.detectChanges();
  }

  /**
   * The queue is unsearchable and unsortable: `LoyaltyAdjustmentService::list`
   * reads exactly `status`. Applying a filter is `ListPageController`'s job
   * and is covered by its own spec; what matters here is that nothing else
   * goes out — least of all a tenant scope.
   */
  it('requests the queue with no search, sort or tenant scope', () => {
    setUp();
    fixture = TestBed.createComponent(LoyaltyAdjustmentListComponent);
    fixture.detectChanges();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/loyalty/adjustments') && r.method === 'GET',
    );
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.params.get('per_page')).toBe('15');
    request.flush(emptyPage());
  });

  /** The maker may never be the checker, whatever the role grants. */
  it('hides the decision controls on the signed-in admin’s own request', () => {
    setUp();
    render();

    const own = pending({ maker_id: 1, maker_type: 'tenant_admin' }) as LoyaltyAdjustment;
    const other = pending({ maker_id: 2, maker_type: 'tenant_admin' }) as LoyaltyAdjustment;

    expect(fixture.componentInstance.canDecide(own)).toBe(false);
    expect(fixture.componentInstance.canDecide(other)).toBe(true);
  });

  it('offers no decision on a request that is no longer pending', () => {
    setUp();
    render();

    const posted = pending({
      status: LoyaltyAdjustmentStatus.POSTED,
      maker_id: 2,
    }) as LoyaltyAdjustment;

    expect(fixture.componentInstance.canDecide(posted)).toBe(false);
  });

  /**
   * The reason this spec exists. A decision is a step-up re-authentication:
   * the note and the operator's own password go together, and the password is
   * dropped the moment the call finishes.
   */
  it('sends the note and the step-up password, then clears the password', () => {
    setUp();
    render();

    const row = pending({ maker_id: 2 }) as LoyaltyAdjustment;
    fixture.componentInstance.startDecision(row, 'approve');
    fixture.componentInstance.decisionForm.setValue({
      decision_note: 'Verified against the order',
      password: 'operator-secret',
    });
    fixture.componentInstance.submitDecision();

    const request = http.expectOne(
      (r) =>
        r.url === apiUrl(`/loyalty/adjustments/${row.public_id}/approve`) && r.method === 'POST',
    );
    expect(request.request.body).toEqual({
      decision_note: 'Verified against the order',
      password: 'operator-secret',
    });

    request.flush({ success: true, statusCode: 200, data: { public_id: row.public_id } });
    fixture.detectChanges();

    expect(fixture.componentInstance.decisionForm.controls.password.value).toBe('');
    expect(fixture.componentInstance.decision()).toBeNull();

    http.expectOne((r) => r.url === apiUrl('/loyalty/adjustments')).flush(emptyPage());
  });

  it('drops the password after a refused decision too', () => {
    setUp();
    render();

    const row = pending({ maker_id: 2 }) as LoyaltyAdjustment;
    fixture.componentInstance.startDecision(row, 'reject');
    fixture.componentInstance.decisionForm.setValue({
      decision_note: 'Not supported',
      password: 'wrong',
    });
    fixture.componentInstance.submitDecision();

    http
      .expectOne((r) => r.url === apiUrl(`/loyalty/adjustments/${row.public_id}/reject`))
      .flush(
        { message: 'The password is incorrect.', errors: { password: ['incorrect'] } },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(fixture.componentInstance.decisionForm.controls.password.value).toBe('');
    // The row stays selected so the note survives and only the password is retyped.
    expect(fixture.componentInstance.decision()?.row.public_id).toBe(row.public_id);
  });
});

function pending(overrides: Partial<LoyaltyAdjustment> = {}): Partial<LoyaltyAdjustment> {
  return {
    public_id: '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
    loyalty_account_id: 4,
    points: -50,
    reason_code: 1,
    explanation: 'Duplicate credit',
    status: LoyaltyAdjustmentStatus.PENDING,
    maker_id: 2,
    maker_type: 'tenant_admin',
    checker_id: null,
    checker_type: null,
    decision_note: null,
    decided_at: null,
    credit_expires_at: null,
    created_at: '2026-09-01T10:00:00.000000Z',
    loyalty_account: { public_id: 'account-uuid', user: { id: 7, name: 'Dana' } },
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
