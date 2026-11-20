import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PayoutStatus } from '@domain/enums/payout-status';
import { SettlementCadence } from '@domain/enums/settlement-cadence';
import { SettlementStatus } from '@domain/enums/settlement-status';
import {
  Payout,
  cadenceUsesClosingDay,
  canApproveSettlement,
  canCancelPayout,
  canDisputeSettlement,
  canFailPayout,
  canHoldPayout,
  canProcessPayout,
  canRecordPayoutPaid,
  canReleasePayout,
  canResolveSettlementDispute,
  canRetryPayout,
  isPositiveAmount,
} from '@domain/models/settlement.model';
import { SettlementsApiService } from './settlements-api.service';
import { apiUrl } from '../../../../testing/api-url';
import { stubFinanceWriteBrowser } from '../../../../testing/finance-write-browser.stub';
import { signInAsOwner } from '../../../../testing/session.stub';

describe('SettlementsApiService', () => {
  let service: SettlementsApiService;
  let http: HttpTestingController;

  stubFinanceWriteBrowser();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SettlementsApiService);
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  });

  afterEach(() => http.verify());

  it('sends the settlement filters the repository reads, and no tenant scope', () => {
    service
      .listSettlements({
        status: SettlementStatus.CLOSED,
        vendorId: 4,
        periodFrom: '2026-01-01',
        periodTo: '2026-02-01',
        dateRange: ['2026-01-01', '2026-03-01'],
      })
      .subscribe();

    const request = expectOne('/settlements', 'GET');
    expect(request.request.params.get('status')).toBe(String(SettlementStatus.CLOSED));
    expect(request.request.params.get('vendorId')).toBe('4');
    // Two independent bounds, not a range pair.
    expect(request.request.params.get('periodFrom')).toBe('2026-01-01');
    expect(request.request.params.get('periodTo')).toBe('2026-02-01');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** "No activity in that window" is a 200 with a message and no data. */
  it('treats an empty generate response as an answer, not a failure', () => {
    let result: unknown = 'unset';
    service
      .generateSettlement({ vendor_id: 4, currency_id: 1, from: '2026-01-01', to: '2026-02-01' })
      .subscribe((value) => (result = value));

    expectOne('/settlements/generate', 'POST').flush({
      success: true,
      statusCode: 200,
      message: 'No activity for this period.',
    });

    expect(result).toBeUndefined();
  });

  /**
   * The reason this spec exists. Approving is the act that creates a payout,
   * so the response is a payout and the caller must not expect a settlement.
   */
  it('reads a payout back from approving a settlement', async () => {
    let payout: Payout | undefined;
    service
      .approveSettlement(5, { vendor_payout_account_id: 12, note: 'Checked' })
      .subscribe((value) => (payout = value));

    const request = await vi.waitFor(() => expectOne('/settlements/5/approve', 'POST'));
    expect(request.request.headers.get('Idempotency-Key')).toEqual(expect.any(String));
    expect(request.request.body).toEqual({ vendor_payout_account_id: 12, note: 'Checked' });
    request.flush(envelope({ id: 31, status: PayoutStatus.PENDING }));

    expect(payout?.id).toBe(31);
  });

  it('disputes, resolves and adjusts on their own routes', async () => {
    service.disputeSettlement(5, { reason: 'Vendor contests the fees' }).subscribe();
    expect(expectOne('/settlements/5/dispute', 'POST').request.body).toEqual({
      reason: 'Vendor contests the fees',
    });

    // Resolving carries no body: it simply returns the statement to CLOSED.
    service.resolveSettlementDispute(5).subscribe();
    expectOne('/settlements/5/resolve-dispute', 'POST');

    service
      .adjustSettlement(5, {
        amount: '-20.00',
        reason: 'Late correction',
      })
      .subscribe();
    const adjust = await vi.waitFor(() => expectOne('/settlements/5/adjust', 'POST'));
    expect(adjust.request.body).toEqual({
      idempotency_key: expect.any(String),
      amount: '-20.00',
      reason: 'Late correction',
    });
  });

  it('sends an idempotency key on each payout action and separates evidence from payment', async () => {
    service.processPayout(7, { bank_account_reference: 'BANK1:OPERATING' }).subscribe();
    const process = await expectPayoutAction('process');
    expect(process.request.body).toEqual({ bank_account_reference: 'BANK1:OPERATING' });

    service.recordPayoutOutcomeUnknown(7, { reason: 'Bank timed out' }).subscribe();
    await expectPayoutAction('outcome-unknown');

    service
      .verifyPayoutEvidence(7, {
        outcome: 'not_executed',
        evidence_reference: 'FIN-7',
        bank_account_reference: 'BANK1:OPERATING',
      })
      .subscribe();
    const review = await expectPayoutAction('verify-evidence');
    expect(review.request.body.outcome).toBe('not_executed');

    service.recordPayoutPaid(7, { note: 'Reviewed' }).subscribe();
    const paid = await expectPayoutAction('paid');
    expect(paid.request.body).toEqual({ note: 'Reviewed' });

    service.failPayout(7, { failure_code: 'NSF' }).subscribe();
    await expectPayoutAction('fail');

    service.retryPayout(7).subscribe();
    await expectPayoutAction('retry');

    service.holdPayout(7, { reason: 'Awaiting proof' }).subscribe();
    await expectPayoutAction('hold');

    service.releasePayout(7).subscribe();
    await expectPayoutAction('release');

    service.cancelPayout(7, { reason: 'Duplicate' }).subscribe();
    await expectPayoutAction('cancel');
  });

  async function expectPayoutAction(action: string) {
    const request = await vi.waitFor(() => expectOne(`/payouts/7/${action}`, 'POST'));
    expect(request.request.headers.get('Idempotency-Key')).toEqual(expect.any(String));
    return request;
  }

  /** The triage filters the payout list exposes. */
  it('sends the two operational payout filters', () => {
    service.listPayouts({ staleProcessing: 48, paidMissingEvidence: 1 }).subscribe();

    const request = expectOne('/payouts', 'GET');
    expect(request.request.params.get('staleProcessing')).toBe('48');
    expect(request.request.params.get('paidMissingEvidence')).toBe('1');
    request.flush(page());
  });

  /** Settings are keyed by vendor, and the single PUT is an upsert. */
  it('reads a setting by vendor id and upserts without one in the path', () => {
    service.showSettingForVendor(4).subscribe();
    expectOne('/settlement-settings/4', 'GET').flush(envelope({ id: 1, vendor_id: 4 }));

    service
      .upsertSetting({
        vendor_id: 4,
        currency_id: 1,
        cadence: SettlementCadence.MONTHLY,
        timezone: 'Africa/Cairo',
        closing_day: 28,
        is_enabled: 1,
      })
      .subscribe();
    const upsert = expectOne('/settlement-settings', 'PUT');
    expect((upsert.request.body as Record<string, unknown>)['vendor_id']).toBe(4);
    expect((upsert.request.body as Record<string, unknown>)['is_enabled']).toBe(1);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** The state machines the services enforce, mirrored as hints for the UI. */
describe('settlement and payout domain rules', () => {
  /** Approval needs a closed statement **and** something to transfer. */
  it('approves only a closed statement with a positive net', () => {
    expect(canApproveSettlement(SettlementStatus.CLOSED, '120.00')).toBe(true);
    expect(canApproveSettlement(SettlementStatus.CLOSED, '0.00')).toBe(false);
    expect(canApproveSettlement(SettlementStatus.CLOSED, '-5.00')).toBe(false);
    expect(canApproveSettlement(SettlementStatus.APPROVED, '120.00')).toBe(false);
  });

  it('recognises a positive decimal string without parsing it', () => {
    expect(isPositiveAmount('0.01')).toBe(true);
    expect(isPositiveAmount('100')).toBe(true);
    expect(isPositiveAmount('0.00')).toBe(false);
    expect(isPositiveAmount('0')).toBe(false);
    expect(isPositiveAmount('-10.00')).toBe(false);
    expect(isPositiveAmount(undefined)).toBe(false);
  });

  it('disputes a closed statement and resolves a disputed one', () => {
    expect(canDisputeSettlement(SettlementStatus.CLOSED)).toBe(true);
    expect(canDisputeSettlement(SettlementStatus.DISPUTED)).toBe(false);
    expect(canResolveSettlementDispute(SettlementStatus.DISPUTED)).toBe(true);
    expect(canResolveSettlementDispute(SettlementStatus.CLOSED)).toBe(false);
  });

  it('offers each payout move only from the status that accepts it', () => {
    expect(canProcessPayout(PayoutStatus.PENDING)).toBe(true);
    expect(canProcessPayout(PayoutStatus.PROCESSING)).toBe(false);

    expect(canRecordPayoutPaid(PayoutStatus.PROCESSING)).toBe(true);
    expect(canRecordPayoutPaid(PayoutStatus.PENDING)).toBe(false);

    expect(canFailPayout(PayoutStatus.PROCESSING)).toBe(true);
    expect(canRetryPayout(PayoutStatus.FAILED)).toBe(true);
    expect(canRetryPayout(PayoutStatus.PENDING)).toBe(false);

    expect(canHoldPayout(PayoutStatus.PENDING)).toBe(true);
    expect(canHoldPayout(PayoutStatus.PROCESSING)).toBe(true);
    expect(canHoldPayout(PayoutStatus.HELD)).toBe(false);
    expect(canReleasePayout(PayoutStatus.HELD)).toBe(true);
  });

  /** Cancelling is the broad one: anything that has not finished. */
  it('cancels anything that is not already paid or cancelled', () => {
    expect(canCancelPayout(PayoutStatus.PENDING)).toBe(true);
    expect(canCancelPayout(PayoutStatus.HELD)).toBe(true);
    expect(canCancelPayout(PayoutStatus.FAILED)).toBe(true);
    expect(canCancelPayout(PayoutStatus.PAID)).toBe(false);
    expect(canCancelPayout(PayoutStatus.CANCELLED)).toBe(false);
    expect(canCancelPayout(null)).toBe(false);
  });

  it('asks for a closing day on every automatic cadence', () => {
    expect(cadenceUsesClosingDay(SettlementCadence.MONTHLY)).toBe(true);
    expect(cadenceUsesClosingDay(SettlementCadence.WEEKLY)).toBe(true);
    expect(cadenceUsesClosingDay(SettlementCadence.BIWEEKLY)).toBe(true);
    expect(cadenceUsesClosingDay(SettlementCadence.MANUAL)).toBe(false);
    expect(cadenceUsesClosingDay(null)).toBe(false);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
}
