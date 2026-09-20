import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { WebhookDeliveryDetailComponent } from './webhook-delivery-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const WEBHOOK_ID = 7;
/** An opaque `public_id`, which is what the resource returns as `id`. */
const DELIVERY_ID = 'whd_3f1c2b4a';
const DELIVERY_URL = `/webhooks/${WEBHOOK_ID}/deliveries/${DELIVERY_ID}`;

describe('WebhookDeliveryDetailComponent', () => {
  let fixture: ComponentFixture<WebhookDeliveryDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    const params = { id: String(WEBHOOK_ID), deliveryId: DELIVERY_ID };

    TestBed.configureTestingModule({
      imports: [WebhookDeliveryDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap(params) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so what the screen shows is the load state
    // and not a missing permission.
    signInAsOwner();
  }

  function flushDelivery(): void {
    http
      .expectOne((r) => r.url === apiUrl(DELIVERY_URL) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: delivery() });
    fixture.detectChanges();
  }

  function flushWebhook(): void {
    http
      .expectOne((r) => r.url === apiUrl(`/webhooks/${WEBHOOK_ID}`) && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: webhook() });
    fixture.detectChanges();
  }

  /** Nothing is on screen yet, so the first read owns the whole body. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(WebhookDeliveryDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    flushDelivery();
    flushWebhook();
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  /**
   * The reason this spec exists: a replay answers 202 and re-reads the
   * delivery, which must dim the attempt history rather than remove it.
   */
  it('keeps the delivery on screen while a replay refetches it', () => {
    setUp();
    fixture = TestBed.createComponent(WebhookDeliveryDetailComponent);
    fixture.detectChanges();
    flushDelivery();
    flushWebhook();

    fixture.componentInstance.retry();
    http
      .expectOne((r) => r.url === apiUrl(`${DELIVERY_URL}/retry`) && r.method === 'POST')
      .flush({ success: true, statusCode: 202, data: delivery() });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.id).toBe(DELIVERY_ID);

    flushDelivery();

    expect(fixture.componentInstance.refreshing()).toBe(false);
  });
});

function delivery(): Record<string, unknown> {
  return {
    id: DELIVERY_ID,
    event_type: 'order.created',
    schema_version: 1,
    occurred_at: '2026-02-01T09:00:00.000000Z',
    payload: { order_id: 11 },
    status: 'FAILED',
    http_status_code: 500,
    response_body: null,
    last_error: 'Upstream error',
    attempt_count: 3,
    manual_replay_count: 0,
    next_retry_at: null,
    delivered_at: null,
    exhausted_at: null,
    attempts: [],
    created_at: '2026-02-01T09:00:00.000000Z',
  };
}

function webhook(): Record<string, unknown> {
  return {
    id: WEBHOOK_ID,
    url: 'https://example.test/hooks/orders',
    events: ['order.created'],
    is_active: 1,
    is_blocked: false,
    block_reason: null,
    consecutive_failures: 1,
    failure_started_at: null,
    disabled_at: null,
    secret_last_rotated_at: null,
    last_triggered_at: '2026-02-01T09:00:00.000000Z',
    last_status_code: 500,
    created_at: '2026-01-01T09:00:00.000000Z',
    updated_at: null,
  };
}
