import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { SettlementDetailComponent } from './settlement-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { stubFinanceWriteBrowser } from '../../../../../testing/finance-write-browser.stub';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('SettlementDetailComponent', () => {
  let fixture: ComponentFixture<SettlementDetailComponent>;
  let http: HttpTestingController;

  stubFinanceWriteBrowser();

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [SettlementDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '5' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '5' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function expectShow() {
    return http.expectOne((r) => r.url === apiUrl('/settlements/5') && r.method === 'GET');
  }

  function render(): void {
    fixture = TestBed.createComponent(SettlementDetailComponent);
    fixture.detectChanges();

    expectShow().flush({ success: true, statusCode: 200, data: settlement() });
    fixture.detectChanges();
  }

  /** Nothing is on screen yet, so the loading block is the honest state. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(SettlementDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.componentInstance.refreshing()).toBe(false);

    expectShow().flush({ success: true, statusCode: 200, data: settlement() });
  });

  /** A re-read dims the statement rather than blanking its totals. */
  it('keeps the statement on screen while it re-reads', () => {
    setUp();
    render();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('ST-0005');

    expectShow().flush({ success: true, statusCode: 200, data: settlement() });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.record()?.id).toBe(5);
  });

  it('reuses a correction key after reopening the statement and resubmitting the same amount', async () => {
    setUp();
    render();
    let component = fixture.componentInstance;
    const reason = 'Approved seller credit';
    const expectCorrection = () =>
      vi.waitFor(() =>
        http.expectOne((r) => r.url === apiUrl('/settlements/5/adjust') && r.method === 'POST'),
      );

    component.startAction('adjust');
    component.adjustForm.setValue({ amount: '01.2', reason });
    component.submitAdjust();
    const first = await expectCorrection();
    const key = first.request.body.idempotency_key;
    expect(key).toEqual(expect.any(String));
    expect(first.request.body).toEqual({ amount: '1.20', reason, idempotency_key: key });
    first.flush({ message: 'Temporary error' }, { status: 503, statusText: 'Service Unavailable' });

    fixture.destroy();
    render();
    component = fixture.componentInstance;
    component.startAction('adjust');
    component.adjustForm.setValue({ amount: '1.20', reason });
    component.submitAdjust();
    const retry = await expectCorrection();
    expect(retry.request.body).toEqual({ amount: '1.20', reason, idempotency_key: key });
    retry.flush({ success: true, statusCode: 200, data: { adjustment_id: 56 } });

    component.startAction('adjust');
    component.adjustForm.setValue({ amount: '1.20', reason });
    component.submitAdjust();
    const next = await expectCorrection();
    expect(next.request.body.idempotency_key).not.toBe(key);
    next.flush({ success: true, statusCode: 201, data: { adjustment_id: 57 } });
  });
});

function settlement(): Record<string, unknown> {
  return {
    id: 5,
    vendor_id: 4,
    currency_id: 1,
    settlement_number: 'ST-0005',
    period_start: '2026-01-01',
    period_end: '2026-01-31',
    gross_amount: '1000.00',
    commission_amount: '100.00',
    net_amount: '900.00',
    carry_forward_amount: '0.00',
    status: SettlementStatus.CLOSED,
    status_label: 'Closed',
    calculation_hash: null,
    closed_at: '2026-02-01T09:00:00.000000Z',
    approved_at: null,
    disputed_at: null,
    paid_at: null,
    approval_note: null,
    dispute_reason: null,
    failure_reason: null,
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
