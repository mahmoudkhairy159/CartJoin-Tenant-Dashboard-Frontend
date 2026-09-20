import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { LoyaltyAccountDetailComponent } from './loyalty-account-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('LoyaltyAccountDetailComponent', () => {
  let fixture: ComponentFixture<LoyaltyAccountDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [LoyaltyAccountDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'ACC-1' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: 'ACC-1' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen shows is the page state
    // and not a permission decision.
    signInAsOwner();
    fixture = TestBed.createComponent(LoyaltyAccountDetailComponent);
  }

  function flushShow(): void {
    http
      .expectOne((r) => r.url === apiUrl('/loyalty/accounts/ACC-1') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: account() });
    fixture.detectChanges();
  }

  it('shows the loading block on first load', () => {
    setUp();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    flushShow();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  /**
   * Suspend, resume and adjust all end in a re-read. The balances must stay
   * readable while it runs rather than vanishing into a loading block.
   */
  it('keeps the account on screen while it refetches', () => {
    setUp();
    fixture.detectChanges();
    flushShow();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.public_id).toBe('ACC-1');

    flushShow();
    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });
});

function account(): Record<string, unknown> {
  return {
    public_id: 'ACC-1',
    status: 'active',
    status_id: 1,
    points_balance: 1200,
    reserved_points: 100,
    available_points: 1100,
    lifetime_points_earned: 4300,
    qualifying_points: 900,
    tier_qualified_at: '2026-01-01T00:00:00.000000Z',
    tier_expires_at: null,
  };
}
