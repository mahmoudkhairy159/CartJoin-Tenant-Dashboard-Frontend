import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { PayoutStatus } from '@domain/enums/payout-status';
import { PayoutDetailComponent } from './payout-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('PayoutDetailComponent', () => {
  let fixture: ComponentFixture<PayoutDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [PayoutDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '7' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '7' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen hides is the state
    // machine and not a missing permission.
    signInAsOwner();
  }

  function render(status: number): void {
    fixture = TestBed.createComponent(PayoutDetailComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: payout(status) });
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. Every refused transition is a 409, so only
   * the legal move out of the current status is ever offered.
   */
  it('offers only the moves the current status allows', () => {
    setUp();
    render(PayoutStatus.PENDING);

    expect(fixture.componentInstance.canProcess()).toBe(true);
    expect(fixture.componentInstance.canHold()).toBe(true);
    expect(fixture.componentInstance.canCancel()).toBe(true);
    expect(fixture.componentInstance.canRecordPaid()).toBe(false);
    expect(fixture.componentInstance.canFail()).toBe(false);
    expect(fixture.componentInstance.canRetry()).toBe(false);
    expect(fixture.componentInstance.canRelease()).toBe(false);
  });

  it('offers paid and fail only while processing', () => {
    setUp();
    render(PayoutStatus.PROCESSING);

    expect(fixture.componentInstance.canRecordPaid()).toBe(true);
    expect(fixture.componentInstance.canFail()).toBe(true);
    expect(fixture.componentInstance.canProcess()).toBe(false);
  });

  /** Retry is the only move out of FAILED, and the only one with its own key. */
  it('offers retry only from failed', () => {
    setUp();
    render(PayoutStatus.FAILED);

    expect(fixture.componentInstance.canRetry()).toBe(true);
    expect(fixture.componentInstance.canProcess()).toBe(false);
  });

  it('requires transfer absence and retains the replacement key on an identical retry', () => {
    setUp();
    render(PayoutStatus.CANCELLED);
    const page = fixture.componentInstance;
    expect(page.canRecover()).toBe(true);

    page.startAction('recover');
    page.recoverForm.setValue({
      vendor_payout_account_id: 18,
      reason: 'Bank confirmed no transfer',
      transfer_confirmed_absent: false,
    });
    page.submitRecovery();
    http.expectNone(apiUrl('/payouts/7/recover'));

    page.recoverForm.controls.transfer_confirmed_absent.setValue(true);
    page.submitRecovery();
    const request = http.expectOne(apiUrl('/payouts/7/recover'));
    expect(request.request.body).toEqual({
      vendor_payout_account_id: 18,
      reason: 'Bank confirmed no transfer',
      transfer_confirmed_absent: true,
      idempotency_key: expect.any(String),
    });
    request.flush({}, { status: 503, statusText: 'Service Unavailable' });

    page.submitRecovery();
    const retry = http.expectOne(apiUrl('/payouts/7/recover'));
    expect(retry.request.body).toEqual(request.request.body);
    retry.flush({}, { status: 503, statusText: 'Service Unavailable' });
  });

  it('offers nothing but viewing once the transfer is paid', () => {
    setUp();
    render(PayoutStatus.PAID);

    expect(fixture.componentInstance.canProcess()).toBe(false);
    expect(fixture.componentInstance.canRecordPaid()).toBe(false);
    expect(fixture.componentInstance.canHold()).toBe(false);
    expect(fixture.componentInstance.canCancel()).toBe(false);
  });

  /** The statement this transfer pays is reachable from the summary card. */
  it('links the settlement it pays', () => {
    setUp();
    render(PayoutStatus.PENDING);

    const link = fixture.nativeElement.querySelector(
      'a[href="/settlements/5"]',
    ) as HTMLAnchorElement | null;

    expect(link).not.toBeNull();
    expect(link?.textContent?.trim()).toBe('#5');
  });

  /** A manual payout has no statement: the row stays readable text. */
  it('renders the settlement as text when the payout has none', () => {
    setUp();
    fixture = TestBed.createComponent(PayoutDetailComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: { ...payout(PayoutStatus.PENDING), settlement_id: null },
      });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href^="/settlements/"]')).toBeNull();
  });

  /** Recording a payment carries the evidence that the transfer happened. */
  it('sends the transfer evidence and keeps the fresh payout', () => {
    setUp();
    render(PayoutStatus.PROCESSING);

    fixture.componentInstance.startAction('paid');
    fixture.componentInstance.paidForm.setValue({
      provider: 'bank',
      transfer_reference: 'TRX-1',
      transferred_at: '2026-02-01T10:00',
      proof_reference: '',
      note: '',
    });
    fixture.componentInstance.submitPaid();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/payouts/7/paid') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;
    expect(body['provider']).toBe('bank');
    expect(body['transfer_reference']).toBe('TRX-1');
    // The `datetime-local` value is converted to a real timestamp.
    expect(String(body['transferred_at'])).toContain('2026-02-01');
    // Blank optionals go out as null, not as empty strings.
    expect(body['proof_reference']).toBeNull();

    request.flush({ success: true, statusCode: 200, data: payout(PayoutStatus.PAID) });
    fixture.detectChanges();

    // Every transition answers the fresh payout, so no re-read is issued.
    expect(fixture.componentInstance.record()?.status).toBe(PayoutStatus.PAID);
    expect(fixture.componentInstance.pendingAction()).toBeNull();
  });

  /** Nothing is on screen yet, so the loading block is the honest state. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(PayoutDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.componentInstance.refreshing()).toBe(false);

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: payout(PayoutStatus.PENDING) });
  });

  /** A re-read dims the payout instead of collapsing it into a loading block. */
  it('keeps the payout on screen while it re-reads', () => {
    setUp();
    render(PayoutStatus.PENDING);

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('PO-0007');

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: payout(PayoutStatus.PROCESSING) });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.record()?.status).toBe(PayoutStatus.PROCESSING);
  });

  /** A reused reference is refused rather than overwriting the earlier one. */
  it('surfaces a duplicate reference without closing the form', () => {
    setUp();
    render(PayoutStatus.PROCESSING);

    fixture.componentInstance.startAction('paid');
    fixture.componentInstance.paidForm.setValue({
      provider: 'bank',
      transfer_reference: 'TRX-1',
      transferred_at: '2026-02-01T10:00',
      proof_reference: '',
      note: '',
    });
    fixture.componentInstance.submitPaid();

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7/paid'))
      .flush(
        {
          message: 'That transfer reference is already used.',
          errors: { 'payout.duplicate-reference': ['That transfer reference is already used.'] },
        },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(fixture.componentInstance.actionError()).toBe(
      'That transfer reference is already used.',
    );
    expect(fixture.componentInstance.pendingAction()).toBe('paid');
  });
});

function payout(status: number): Record<string, unknown> {
  return {
    id: 7,
    vendor_id: 4,
    settlement_id: 5,
    payout_number: 'PO-0007',
    vendor_payout_account_id: 12,
    currency_id: 1,
    destination_snapshot: { bank: 'Test Bank', masked_iban: '****1234' },
    amount: '250.00',
    provider: null,
    transfer_reference: null,
    proof_reference: null,
    note: null,
    status,
    status_label: 'Status',
    failure_code: null,
    failure_reason: null,
    hold_reason: null,
    processing_at: null,
    transferred_at: null,
    paid_at: null,
    held_at: null,
    failed_at: null,
    cancelled_at: null,
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
