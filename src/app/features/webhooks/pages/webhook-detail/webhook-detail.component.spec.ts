import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { WebhookDetailComponent } from './webhook-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const WEBHOOK_ID = 7;

describe('WebhookDetailComponent', () => {
  let fixture: ComponentFixture<WebhookDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [WebhookDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: String(WEBHOOK_ID) })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: String(WEBHOOK_ID) }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen shows is the load state
    // and not a missing permission.
    signInAsOwner();
  }

  function flushWebhook(): void {
    http
      .expectOne((r) => r.url === apiUrl(`/webhooks/${WEBHOOK_ID}`) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: webhook() });
    fixture.detectChanges();
  }

  it('removes a legacy secret from history without revealing it', () => {
    const previousState = history.state;
    history.replaceState({ navigationId: 1, secret: 'legacy-placeholder' }, '');
    try {
      setUp();
      fixture = TestBed.createComponent(WebhookDetailComponent);

      expect(fixture.componentInstance.revealedSecret()).toBeNull();
      expect(history.state).toEqual({ navigationId: 1 });
      flushWebhook();
    } finally {
      history.replaceState(previousState, '');
    }
  });

  /** Nothing is on screen yet, so the first read owns the whole body. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(WebhookDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    flushWebhook();
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  /**
   * The reason this spec exists: a rotation or a replay re-reads the webhook,
   * and that must dim the record rather than swap it for a spinner.
   */
  it('keeps the webhook on screen while it refetches', () => {
    setUp();
    fixture = TestBed.createComponent(WebhookDetailComponent);
    fixture.detectChanges();
    flushWebhook();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.id).toBe(WEBHOOK_ID);

    flushWebhook();

    expect(fixture.componentInstance.refreshing()).toBe(false);
  });
});

function webhook(): Record<string, unknown> {
  return {
    id: WEBHOOK_ID,
    url: 'https://example.test/hooks/orders',
    events: ['order.created'],
    is_active: 1,
    is_blocked: false,
    block_reason: null,
    consecutive_failures: 0,
    failure_started_at: null,
    disabled_at: null,
    secret_last_rotated_at: null,
    last_triggered_at: '2026-02-01T09:00:00.000000Z',
    last_status_code: 200,
    created_at: '2026-01-01T09:00:00.000000Z',
    updated_at: null,
  };
}
