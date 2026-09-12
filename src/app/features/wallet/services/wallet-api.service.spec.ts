import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletAdjustmentDirection } from '@domain/enums/wallet-adjustment-direction';
import { WalletAdjustmentStatus } from '@domain/enums/wallet-adjustment-status';
import { WalletExportStatus } from '@domain/enums/wallet-export-status';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import {
  canBeginClosingAccount,
  canCloseAccount,
  canDecideAdjustment,
  canFreezeAccount,
  canResolveCase,
  canUnfreezeAccount,
  enumValue,
  exportStatusFromName,
  isOwnAdjustment,
  isTerminalExportStatus,
  isZeroAmount,
} from '@domain/models/wallet.model';
import { WalletApiService } from './wallet-api.service';
import { apiUrl } from '../../../../testing/api-url';

const UUID = '3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f607';

describe('WalletApiService', () => {
  let service: WalletApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WalletApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Like loyalty and gift cards, the pagination block has no `per_page`. */
  it('restores the requested page size every list omits', () => {
    let result: { pagination: { per_page: number } } | undefined;
    service.listAccounts({ per_page: 50 }).subscribe((value) => (result = value));

    expectOne('/wallet/accounts', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ public_id: UUID }],
        pagination: { current_page: 1, last_page: 1, total: 1 },
      },
    });

    expect(result?.pagination.per_page).toBe(50);
  });

  /** `$request->only([...])` decides what is reachable; keys are snake_case. */
  it('sends the three account filters the controller forwards', () => {
    service
      .listAccounts({ search: 'dana', status: WalletAccountStatus.FROZEN, currency_id: 3 })
      .subscribe();

    const request = expectOne('/wallet/accounts', 'GET');
    expect(request.request.params.get('search')).toBe('dana');
    expect(request.request.params.get('status')).toBe(String(WalletAccountStatus.FROZEN));
    expect(request.request.params.get('currency_id')).toBe('3');
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** The ledger takes two separate date bounds, not a range pair. */
  it('sends the ledger filters on the account’s own route', () => {
    service.listLedger(UUID, { date_from: '2026-01-01', date_to: '2026-02-01' }).subscribe();

    const request = expectOne(`/wallet/accounts/${UUID}/ledger`, 'GET');
    expect(request.request.params.get('date_from')).toBe('2026-01-01');
    expect(request.request.params.get('date_to')).toBe('2026-02-01');
    request.flush(page());
  });

  /** Single reads are wrapped in a named key, not returned as the payload. */
  it('unwraps the named single-read envelopes', () => {
    let account: { public_id?: string } | undefined;
    service.showAccount(UUID).subscribe((value) => (account = value));
    expectOne(`/wallet/accounts/${UUID}`, 'GET').flush(
      envelope({ account: { public_id: UUID, posted_balance: '10.00' } }),
    );
    expect(account?.public_id).toBe(UUID);

    let reconciliationCase: { public_id?: string } | undefined;
    service.showCase(UUID).subscribe((value) => (reconciliationCase = value));
    expectOne(`/wallet/reconciliation-cases/${UUID}`, 'GET').flush(
      envelope({ case: { public_id: UUID } }),
    );
    expect(reconciliationCase?.public_id).toBe(UUID);

    let walletExport: { public_id?: string } | undefined;
    service.showExport(UUID).subscribe((value) => (walletExport = value));
    expectOne(`/wallet/exports/${UUID}`, 'GET').flush(envelope({ export: { public_id: UUID } }));
    expect(walletExport?.public_id).toBe(UUID);
  });

  it('drives the four lifecycle routes with a reason code', () => {
    const payload = { reason_code: 'FRAUD_REVIEW', note: 'Flagged by risk' };

    service.freezeAccount(UUID, payload).subscribe();
    expect(expectOne(`/wallet/accounts/${UUID}/freeze`, 'POST').request.body).toEqual(payload);

    service.unfreezeAccount(UUID, payload).subscribe();
    expectOne(`/wallet/accounts/${UUID}/unfreeze`, 'POST');

    service.beginClosingAccount(UUID, payload).subscribe();
    expectOne(`/wallet/accounts/${UUID}/begin-closing`, 'POST');

    service.closeAccount(UUID, payload).subscribe();
    expectOne(`/wallet/accounts/${UUID}/close`, 'POST');
  });

  /**
   * The reason this spec exists. The key is a **header**, not a body field —
   * omitting it is a 422 naming `idempotency_key`, which no payload contains.
   */
  it('sends the idempotency key as a header, never in the body', () => {
    service
      .submitAdjustment(UUID, {
        direction: WalletAdjustmentDirection.CREDIT,
        amount: '25.00',
        reason_code: 'GOODWILL',
        note: 'Late delivery',
      })
      .subscribe();

    const request = expectOne(`/wallet/accounts/${UUID}/adjustments`, 'POST');
    expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(Object.keys(request.request.body as Record<string, unknown>)).not.toContain(
      'idempotency_key',
    );
    // Positive amount; `direction` carries the sign.
    expect((request.request.body as Record<string, unknown>)['amount']).toBe('25.00');
  });

  it('keeps an idempotency key the caller did supply', () => {
    service
      .submitAdjustment(
        UUID,
        {
          direction: WalletAdjustmentDirection.DEBIT,
          amount: '5.00',
          reason_code: 'CORRECTION',
          note: 'Duplicate credit',
        },
        { idempotencyKey: 'mine' },
      )
      .subscribe();

    expect(
      expectOne(`/wallet/accounts/${UUID}/adjustments`, 'POST').request.headers.get(
        'Idempotency-Key',
      ),
    ).toBe('mine');
  });

  /** A decision carries a note only — no password, unlike loyalty. */
  it('sends only the note on approve and reject', () => {
    service.approveAdjustment(UUID, { decision_note: 'Verified' }).subscribe();
    expect(expectOne(`/wallet/adjustments/${UUID}/approve`, 'POST').request.body).toEqual({
      decision_note: 'Verified',
    });

    service.rejectAdjustment(UUID, { decision_note: 'No evidence' }).subscribe();
    expectOne(`/wallet/adjustments/${UUID}/reject`, 'POST');
  });

  it('resolves a case and reads the liability report', () => {
    service.resolveCase(UUID, { resolution_note: 'Drift corrected' }).subscribe();
    expectOne(`/wallet/reconciliation-cases/${UUID}/resolve`, 'POST').flush(
      envelope({ case: { public_id: UUID } }),
    );

    service.liability().subscribe();
    expectOne('/wallet/liability', 'GET').flush(envelope({ tenant_id: 1, rows: [] }));
  });

  /** The download route answers JSON, so it is a GET like any other. */
  it('queues an export and confirms the file without downloading it', () => {
    service.startExport({ export_type: 'ledger' }).subscribe();
    expect(
      (expectOne('/wallet/exports', 'POST').request.body as Record<string, unknown>)['export_type'],
    ).toBe('ledger');

    service.confirmExportFile(UUID).subscribe();
    const download = expectOne(`/wallet/exports/${UUID}/download`, 'GET');
    expect(download.request.responseType).toBe('json');
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** The rules the services enforce, mirrored as hints for the UI. */
describe('wallet domain rules', () => {
  it('reads an enum from either wire shape', () => {
    // Hand-built account payload.
    expect(enumValue({ value: 2, name: 'FROZEN', label: 'Frozen' })).toBe(2);
    // Raw model row.
    expect(enumValue(2)).toBe(2);
    expect(enumValue(null)).toBeNull();
    expect(enumValue('FROZEN')).toBeNull();
  });

  it('offers only the legal transition out of each status', () => {
    expect(canFreezeAccount(WalletAccountStatus.ACTIVE)).toBe(true);
    expect(canFreezeAccount(WalletAccountStatus.FROZEN)).toBe(false);

    expect(canUnfreezeAccount(WalletAccountStatus.FROZEN)).toBe(true);
    expect(canUnfreezeAccount(WalletAccountStatus.ACTIVE)).toBe(false);

    expect(canBeginClosingAccount(WalletAccountStatus.ACTIVE)).toBe(true);
    expect(canBeginClosingAccount(WalletAccountStatus.FROZEN)).toBe(true);
    expect(canBeginClosingAccount(WalletAccountStatus.CLOSING)).toBe(false);
    expect(canBeginClosingAccount(null)).toBe(false);
  });

  /** Closing needs zero balances as well as the right status. */
  it('closes only a drained account that is already closing', () => {
    expect(canCloseAccount(WalletAccountStatus.CLOSING, '0.00', '0.00')).toBe(true);
    expect(canCloseAccount(WalletAccountStatus.CLOSING, '10.00', '0.00')).toBe(false);
    expect(canCloseAccount(WalletAccountStatus.CLOSING, '0.00', '2.50')).toBe(false);
    expect(canCloseAccount(WalletAccountStatus.ACTIVE, '0.00', '0.00')).toBe(false);
  });

  /** Money is a string end to end, so zero is matched, never parsed. */
  it('recognises every spelling of a zero balance', () => {
    expect(isZeroAmount('0')).toBe(true);
    expect(isZeroAmount('0.00')).toBe(true);
    expect(isZeroAmount('0.0000')).toBe(true);
    expect(isZeroAmount('-0.00')).toBe(true);
    expect(isZeroAmount(' 0.00 ')).toBe(true);
    expect(isZeroAmount('0.01')).toBe(false);
    expect(isZeroAmount('10.00')).toBe(false);
    expect(isZeroAmount(undefined)).toBe(false);
  });

  it('decides only a pending adjustment', () => {
    expect(canDecideAdjustment(WalletAdjustmentStatus.PENDING)).toBe(true);
    expect(canDecideAdjustment(WalletAdjustmentStatus.POSTED)).toBe(false);
    expect(canDecideAdjustment(null)).toBe(false);
  });

  /**
   * `requested_by_type` is the actor's PHP class name, so it is matched by
   * suffix rather than by a string this client would have to hard-code.
   */
  it('recognises the signed-in admin as the maker', () => {
    const own = {
      requested_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
      requested_by_id: 7,
    };
    expect(isOwnAdjustment(own, 7)).toBe(true);
    expect(isOwnAdjustment(own, 9)).toBe(false);
    expect(isOwnAdjustment(own, null)).toBe(false);
    // A platform admin with the same numeric id is a different person.
    expect(
      isOwnAdjustment(
        { requested_by_type: 'Modules\\Admin\\App\\Models\\Admin', requested_by_id: 7 },
        7,
      ),
    ).toBe(false);
  });

  it('resolves only a live case', () => {
    expect(canResolveCase(WalletReconciliationStatus.OPEN)).toBe(true);
    expect(canResolveCase(WalletReconciliationStatus.INVESTIGATING)).toBe(true);
    expect(canResolveCase(WalletReconciliationStatus.RESOLVED)).toBe(false);
    expect(canResolveCase(WalletReconciliationStatus.DISMISSED)).toBe(false);
  });

  it('stops polling once an export can no longer change', () => {
    expect(isTerminalExportStatus(WalletExportStatus.COMPLETED)).toBe(true);
    expect(isTerminalExportStatus(WalletExportStatus.FAILED)).toBe(true);
    expect(isTerminalExportStatus(WalletExportStatus.EXPIRED)).toBe(true);
    expect(isTerminalExportStatus(WalletExportStatus.QUEUED)).toBe(false);
    expect(isTerminalExportStatus(null)).toBe(false);
  });

  /** The queue response is the one place a status arrives as a name. */
  it('maps the dispatch status name back to its generated value', () => {
    expect(exportStatusFromName('QUEUED')).toBe(WalletExportStatus.QUEUED);
    expect(exportStatusFromName('COMPLETED')).toBe(WalletExportStatus.COMPLETED);
    expect(exportStatusFromName('queued')).toBeNull();
    expect(exportStatusFromName(undefined)).toBeNull();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({ items: [], pagination: { current_page: 1, last_page: 1, total: 0 } });
}
