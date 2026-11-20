import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletAdjustmentDirection } from '@domain/enums/wallet-adjustment-direction';
import { WalletAccountDetailComponent } from './wallet-account-detail.component';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const UUID = '3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f607';

describe('WalletAccountDetailComponent', () => {
  let fixture: ComponentFixture<WalletAccountDetailComponent>;
  let http: HttpTestingController;

  function setUp(permissions?: readonly PermissionKey[]): void {
    TestBed.configureTestingModule({
      imports: [WalletAccountDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: UUID })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: UUID }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    if (permissions) {
      signInWith(permissions);
    } else {
      signInAsOwner();
    }
  }

  function render(account: Record<string, unknown> = activeAccount()): void {
    fixture = TestBed.createComponent(WalletAccountDetailComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl(`/wallet/accounts/${UUID}`) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { account } });
    fixture.detectChanges();
  }

  function flushLedger(): void {
    http
      .expectOne((r) => r.url === apiUrl(`/wallet/accounts/${UUID}/ledger`) && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: { items: [], pagination: { current_page: 1, last_page: 1, total: 0 } },
      });
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. A refused transition is a 409, so only the
   * legal move out of the current status is offered.
   */
  it('offers only the transition the current status allows', () => {
    setUp();
    render();
    flushLedger();

    expect(fixture.componentInstance.canFreeze()).toBe(true);
    expect(fixture.componentInstance.canUnfreeze()).toBe(false);
    expect(fixture.componentInstance.canBeginClosing()).toBe(true);
    // ACTIVE, not CLOSING — closing cannot be skipped.
    expect(fixture.componentInstance.canClose()).toBe(false);
  });

  /** Closing needs zero balances as well as the CLOSING status. */
  it('withholds close until the balances are drained', () => {
    setUp();
    render({
      ...activeAccount(),
      status: { value: WalletAccountStatus.CLOSING, name: 'CLOSING', label: 'Closing' },
      posted_balance: '12.00',
      available_balance: '12.00',
    });
    flushLedger();

    expect(fixture.componentInstance.canClose()).toBe(false);

    fixture.componentInstance.record.set({
      ...fixture.componentInstance.record()!,
      posted_balance: '0.00',
      held_balance: '0.00',
      available_balance: '0.00',
    });
    expect(fixture.componentInstance.canClose()).toBe(true);
  });

  /** The account payload wraps each enum in `{value, name, label}`. */
  it('reads a status that arrives as an object, not an integer', () => {
    setUp();
    render();
    flushLedger();

    expect(fixture.componentInstance.chip(fixture.componentInstance.record()?.status)).toBe(
      WalletAccountStatus.ACTIVE,
    );
  });

  it('sends the reason code and note to the chosen lifecycle route', () => {
    setUp();
    render();
    flushLedger();

    fixture.componentInstance.startLifecycle('freeze');
    fixture.componentInstance.lifecycleForm.setValue({
      reason_code: 'FRAUD_REVIEW',
      note: 'Flagged by risk',
    });
    fixture.componentInstance.submitLifecycle();

    const request = http.expectOne(
      (r) => r.url === apiUrl(`/wallet/accounts/${UUID}/freeze`) && r.method === 'POST',
    );
    expect(request.request.body).toEqual({
      reason_code: 'FRAUD_REVIEW',
      note: 'Flagged by risk',
    });
    expect(Object.keys(request.request.body as Record<string, unknown>)).not.toContain('tenant_id');
  });

  /** The 409 is the server refusing a move this page cannot fully predict. */
  it('surfaces a refused transition rather than second-guessing it', () => {
    setUp();
    render({
      ...activeAccount(),
      status: { value: WalletAccountStatus.CLOSING, name: 'CLOSING', label: 'Closing' },
      posted_balance: '0.00',
      held_balance: '0.00',
      available_balance: '0.00',
    });
    flushLedger();

    fixture.componentInstance.startLifecycle('close');
    fixture.componentInstance.lifecycleForm.setValue({ reason_code: 'DONE', note: '' });
    fixture.componentInstance.submitLifecycle();

    http
      .expectOne((r) => r.url === apiUrl(`/wallet/accounts/${UUID}/close`))
      .flush(
        {
          message: 'An open reconciliation case blocks closing.',
          errors: ['wallet-close-blocked'],
        },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(fixture.componentInstance.lifecycleError()).toBe(
      'An open reconciliation case blocks closing.',
    );
  });

  /** The key is a header; the body has no idempotency field to carry it. */
  it('raises an adjustment with a positive amount and a header key', () => {
    setUp();
    render();
    flushLedger();

    fixture.componentInstance.openAdjust();
    fixture.componentInstance.adjustmentForm.setValue({
      direction: WalletAdjustmentDirection.DEBIT,
      amount: '15.50',
      reason_code: 'CORRECTION',
      note: 'Duplicate credit',
    });
    fixture.componentInstance.submitAdjustment();

    const request = http.expectOne(
      (r) => r.url === apiUrl(`/wallet/accounts/${UUID}/adjustments`) && r.method === 'POST',
    );
    const key = request.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    expect(request.request.body).toEqual({
      direction: WalletAdjustmentDirection.DEBIT,
      amount: '15.50',
      reason_code: 'CORRECTION',
      note: 'Duplicate credit',
    });
    request.flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.componentInstance.submitAdjustment();
    const retry = http.expectOne(r => r.url === apiUrl(`/wallet/accounts/${UUID}/adjustments`) && r.method === 'POST');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({}, { status: 503, statusText: 'Unavailable' });
  });

  it('rejects an amount that is not a positive decimal', () => {
    setUp();
    render();
    flushLedger();

    fixture.componentInstance.openAdjust();
    fixture.componentInstance.adjustmentForm.patchValue({
      amount: '-5.00',
      reason_code: 'X',
      note: 'n',
    });
    fixture.componentInstance.submitAdjustment();

    http.expectNone((r) => r.url === apiUrl(`/wallet/accounts/${UUID}/adjustments`));
  });

  /**
   * `ledger.show` is a second key on top of `accounts.show`, so the tab is
   * absent for a role that holds only the first — and its absence is not an
   * error, so no ledger request is made either.
   */
  it('hides the ledger tab from a role without `ledger.show`', () => {
    setUp([WALLET_PERMISSIONS.accountsShow]);
    render();

    expect(fixture.componentInstance.canReadLedger()).toBe(false);
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual(['overview']);
    http.expectNone((r) => r.url === apiUrl(`/wallet/accounts/${UUID}/ledger`));
  });

  /** A first read owns the page; a re-read only dims the balances already on it. */
  it('collapses into the loading block only on a first read', () => {
    setUp();
    fixture = TestBed.createComponent(WalletAccountDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    http
      .expectOne((r) => r.url === apiUrl(`/wallet/accounts/${UUID}`) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { account: activeAccount() } });
    fixture.detectChanges();
    flushLedger();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    // The balance stays on screen, still the string the server sent.
    expect(fixture.componentInstance.record()?.posted_balance).toBe('120.00');
    expect(fixture.nativeElement.textContent).toContain('Dana');

    http
      .expectOne((r) => r.url === apiUrl(`/wallet/accounts/${UUID}`) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { account: activeAccount() } });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    flushLedger();
  });

  it('links the customer on the overview to their user record', () => {
    setUp();
    render();
    flushLedger();

    const link = fixture.nativeElement.querySelector(
      'app-entity-link a[href="/users/7"]',
    ) as HTMLAnchorElement | null;
    expect(link?.textContent?.trim()).toBe('Dana');
  });

  /** A denied `users.show` must leave readable text, not a dead link. */
  it('renders the customer as plain text without `users.show`', () => {
    setUp([WALLET_PERMISSIONS.accountsShow]);
    render();

    expect(fixture.nativeElement.querySelector('app-entity-link a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Dana');
  });
});

function activeAccount(): Record<string, unknown> {
  return {
    public_id: UUID,
    currency: { id: 1, code: 'EGP' },
    posted_balance: '120.00',
    held_balance: '20.00',
    available_balance: '100.00',
    // Hand-built payloads wrap the enum; the raw-model lists do not.
    status: { value: WalletAccountStatus.ACTIVE, name: 'ACTIVE', label: 'Active' },
    last_activity_at: '2026-09-01T10:00:00+00:00',
    user: { id: 7, name: 'Dana', email: 'dana@example.com' },
  };
}
