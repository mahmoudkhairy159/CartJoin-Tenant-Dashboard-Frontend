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
import { stubFinanceWriteBrowser } from '../../../../../testing/finance-write-browser.stub';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('PayoutDetailComponent', () => {
  let fixture: ComponentFixture<PayoutDetailComponent>;
  let http: HttpTestingController;

  stubFinanceWriteBrowser();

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

  function render(status: number, overrides: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(PayoutDetailComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/payouts/7') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { ...payout(status), ...overrides } });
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

  it('blocks completion, failure and cancellation while the transfer outcome is unknown', () => {
    setUp();
    render(PayoutStatus.OUTCOME_UNKNOWN, {
      requires_outcome_evidence: true,
      processing_actor_id: 2,
    });
    const page = fixture.componentInstance;

    expect(page.canVerifyEvidence()).toBe(true);
    expect(page.canRecordPaid()).toBe(false);
    expect(page.canFail()).toBe(false);
    expect(page.canCancel()).toBe(false);
    expect(page.canProcess()).toBe(false);
  });

  it('gates retries and replacements on the evidence recorded for the attempt', async () => {
    setUp();
    render(PayoutStatus.CANCELLED, { requires_outcome_evidence: true, processing_actor_id: 2 });
    let page = fixture.componentInstance;
    expect(page.canRecover()).toBe(false);
    expect(page.canVerifyEvidence()).toBe(true);

    const recoverPayload = {
      vendor_payout_account_id: 18,
      reason: 'Destination changed',
    };
    const evidence = {
      requires_outcome_evidence: false,
      evidence_outcome: 'not_executed',
    };
    const expectReplacement = () => vi.waitFor(() => http.expectOne(apiUrl('/payouts/7/recover')));

    fixture.destroy();
    render(PayoutStatus.CANCELLED, evidence);
    page = fixture.componentInstance;
    expect(page.canRecover()).toBe(true);
    page.startAction('recover');
    page.recoverForm.setValue(recoverPayload);
    page.submitRecovery();

    const request = await expectReplacement();
    expect(request.request.body).toEqual(recoverPayload);
    const key = request.request.headers.get('Idempotency-Key');
    expect(key).toEqual(expect.any(String));
    request.flush({}, { status: 503, statusText: 'Service Unavailable' });

    fixture.destroy();
    render(PayoutStatus.CANCELLED, evidence);
    page = fixture.componentInstance;
    page.startAction('recover');
    page.recoverForm.setValue(recoverPayload);
    page.submitRecovery();
    const retry = await expectReplacement();
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({}, { status: 503, statusText: 'Service Unavailable' });
  });

  it('keeps platform holds outside tenant release and cancellation', () => {
    setUp();
    render(PayoutStatus.HELD, { hold_origin: 'platform' });
    expect(fixture.componentInstance.canRelease()).toBe(false);
    expect(fixture.componentInstance.canCancel()).toBe(false);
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

  it('records payment using retained evidence and keeps the fresh payout', async () => {
    setUp();
    render(PayoutStatus.PROCESSING, { evidence_outcome: 'paid', evidence_verified_by_id: 2 });

    fixture.componentInstance.startAction('paid');
    fixture.componentInstance.paidForm.setValue({ note: '' });
    fixture.componentInstance.submitPaid();

    const request = await vi.waitFor(() =>
      http.expectOne((r) => r.url === apiUrl('/payouts/7/paid') && r.method === 'POST'),
    );
    expect(request.request.headers.get('Idempotency-Key')).toEqual(expect.any(String));
    expect(request.request.body).toEqual({ note: null });

    request.flush({ success: true, statusCode: 200, data: payout(PayoutStatus.PAID) });
    fixture.detectChanges();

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

  it('surfaces duplicate bank evidence without closing the form', async () => {
    setUp();
    render(PayoutStatus.OUTCOME_UNKNOWN, {
      requires_outcome_evidence: true,
      processing_actor_id: 2,
    });

    const page = fixture.componentInstance;
    page.startAction('evidence');
    page.selectEvidenceOutcome('not_executed');
    page.evidenceForm.patchValue({
      bank_account_reference: 'BANK1:OPERATING',
      evidence_reference: 'FIN-7',
    });
    page.submitEvidence();

    const review = await vi.waitFor(() => http.expectOne(apiUrl('/payouts/7/verify-evidence')));
    review.flush(
      {
        message: 'That bank evidence is already used.',
        errors: { 'payout.recovery-conflict': ['That bank evidence is already used.'] },
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(page.actionError()).toBe('That bank evidence is already used.');
    expect(page.pendingAction()).toBe('evidence');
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
