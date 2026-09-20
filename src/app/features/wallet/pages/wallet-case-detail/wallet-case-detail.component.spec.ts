import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import { WalletCaseDetailComponent } from './wallet-case-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const PUBLIC_ID = 'wrc_7f3a9c21';
const CASE_URL = `/wallet/reconciliation-cases/${PUBLIC_ID}`;

describe('WalletCaseDetailComponent', () => {
  let fixture: ComponentFixture<WalletCaseDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [WalletCaseDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: PUBLIC_ID })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: PUBLIC_ID }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen shows is the load state
    // and not a missing permission.
    signInAsOwner();
  }

  function flushCase(): void {
    http
      .expectOne((r) => r.url === apiUrl(CASE_URL) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { case: reconciliationCase() } });
    fixture.detectChanges();
  }

  /** Nothing is on screen yet, so the first read owns the whole body. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(WalletCaseDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    flushCase();
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  /** The reason this spec exists: a refetch dims the case, it does not remove it. */
  it('keeps the case on screen while it refetches', () => {
    setUp();
    fixture = TestBed.createComponent(WalletCaseDetailComponent);
    fixture.detectChanges();
    flushCase();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.public_id).toBe(PUBLIC_ID);

    flushCase();

    expect(fixture.componentInstance.refreshing()).toBe(false);
  });
});

/** Money stays a string all the way through, exactly as the API sends it. */
function reconciliationCase(): Record<string, unknown> {
  return {
    id: 12,
    public_id: PUBLIC_ID,
    wallet_account_id: 4,
    case_type: WalletReconciliationCaseType.BALANCE_DRIFT,
    severity: WalletReconciliationSeverity.HIGH,
    status: WalletReconciliationStatus.OPEN,
    expected_amount: '120.00',
    actual_amount: '119.50',
    difference_amount: '0.50',
    evidence: { source: 'nightly-sweep' },
    resolution_note: null,
    detected_at: '2026-02-01T09:00:00.000000Z',
    last_detected_at: '2026-02-01T09:00:00.000000Z',
    resolved_at: null,
  };
}
