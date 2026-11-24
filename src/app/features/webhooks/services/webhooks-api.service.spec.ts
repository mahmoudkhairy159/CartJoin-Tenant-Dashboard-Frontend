import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  WEBHOOK_DELIVERY_STATUS_NAMES,
  Webhook,
  canRetryDelivery,
  isWebhookDeliverable,
} from '@domain/models/webhook.model';
import { WebhooksApiService } from './webhooks-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('WebhooksApiService', () => {
  let service: WebhooksApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WebhooksApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the filters the two filter classes implement, and no tenant scope', () => {
    service
      .listRecords({ search: 'example', isActive: 1, blocked: 0, event: 'order.placed' })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('webhooks'));
    expect(request.request.params.get('search')).toBe('example');
    expect(request.request.params.get('isActive')).toBe('1');
    // `0` means `whereNull('blocked_at')`, not "any".
    expect(request.request.params.get('blocked')).toBe('0');
    expect(request.request.params.get('event')).toBe('order.placed');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** The secret exists in exactly these two responses. */
  it('reads the one-time secret from create and rotate', () => {
    let created: string | undefined;
    service
      .createRecord({ url: 'https://example.com/hook', events: ['order.placed'] })
      .subscribe((result) => {
        created = result?.secret;
      });
    const create = http.expectOne((r) => r.url === apiUrl('webhooks'));
    expect(create.request.method).toBe('POST');
    create.flush(envelope({ webhook: webhook(), secret: 'whsec_first' }));
    expect(created).toBe('whsec_first');

    let rotated: string | undefined;
    service.rotateSecret(3).subscribe((result) => {
      rotated = result?.secret;
    });
    const rotate = http.expectOne((r) => r.url === apiUrl('webhooks/3/rotate-secret'));
    expect(rotate.request.method).toBe('POST');
    expect(rotate.request.body).toBeNull();
    rotate.flush(envelope({ webhook: webhook(), secret: 'whsec_second' }));
    expect(rotated).toBe('whsec_second');
  });

  /**
   * The reason this spec exists: a delivery is addressed by its `public_id`,
   * an opaque string — not by the row id — on both the read and the replay.
   */
  it('addresses a delivery by its public id', () => {
    service.showDelivery(3, 'dlv_01HT').subscribe();
    const read = http.expectOne((r) => r.url === apiUrl('webhooks/3/deliveries/dlv_01HT'));
    expect(read.request.method).toBe('GET');
    read.flush(envelope(delivery()));

    service.retryDelivery(3, 'dlv_01HT').subscribe();
    const replay = http.expectOne((r) => r.url === apiUrl('webhooks/3/deliveries/dlv_01HT/retry'));
    expect(replay.request.method).toBe('POST');
    replay.flush(envelope(delivery()), { status: 202, statusText: 'Accepted' });
  });

  it('uses the backend versioned event catalog', () => {
    const catalog = {
      events: [{ name: 'review.published', schema_version: 2, example_data: { revision: 3 } }],
      delivery: { max_automatic_attempts: 6, replay_retention_days: 30 },
    };
    service.eventCatalog().subscribe((result) => expect(result).toEqual(catalog));
    http.expectOne(apiUrl('/webhooks/events')).flush({ success: true, statusCode: 200, data: catalog });
  });

  it('sends optional overlap and can revoke just the previous secret', () => {
    service.rotateSecret(3, {}, 24).subscribe();
    const rotate = http.expectOne(apiUrl('webhooks/3/rotate-secret'));
    expect(rotate.request.body).toEqual({ overlap_hours: 24 });
    rotate.flush(envelope({ webhook: webhook(), secret: 'new-signing-key' }));

    service.revokePreviousSecret(3).subscribe();
    const revoke = http.expectOne(apiUrl('webhooks/3/previous-secret'));
    expect(revoke.request.method).toBe('DELETE');
    revoke.flush(envelope(webhook()));
  });

  /** The log filters on the status **name**, which is what the resource returns. */
  it('filters deliveries by the status name', () => {
    service.listDeliveries(3, { status: 'FAILED', eventType: 'payment.failed' }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('webhooks/3/deliveries'));
    expect(request.request.params.get('status')).toBe('FAILED');
    expect(request.request.params.get('eventType')).toBe('payment.failed');
    request.flush(page());
  });
});

describe('webhook rules', () => {
  /** `TenantWebhook::isDeliverable()` — active and not blocked. */
  it('treats a blocked webhook as undeliverable however active it is', () => {
    expect(isWebhookDeliverable(webhook({ is_active: 1, is_blocked: false }))).toBe(true);
    expect(isWebhookDeliverable(webhook({ is_active: 1, is_blocked: true }))).toBe(false);
    expect(isWebhookDeliverable(webhook({ is_active: 0, is_blocked: false }))).toBe(false);
  });

  /**
   * `retryForTenant` replays a failed, exhausted or delivered delivery, and
   * refuses a pending or cancelled one with a **404** — so the control is
   * hidden rather than offered and left to fail.
   */
  it('offers a replay only for the statuses the service accepts', () => {
    const live = webhook({ is_active: 1, is_blocked: false });

    expect(canRetryDelivery({ status: 'FAILED', event_type: 'order.placed', schema_version: 1 }, live)).toBe(true);
    expect(canRetryDelivery({ status: 'EXHAUSTED', event_type: 'order.placed', schema_version: 1 }, live)).toBe(true);
    expect(canRetryDelivery({ status: 'DELIVERED', event_type: 'order.placed', schema_version: 1 }, live)).toBe(true);
    expect(canRetryDelivery({ status: 'PENDING', event_type: 'order.placed', schema_version: 1 }, live)).toBe(false);
    expect(canRetryDelivery({ status: 'CANCELLED', event_type: 'order.placed', schema_version: 1 }, live)).toBe(false);
  });

  /** A replay also needs the webhook itself to be deliverable. */
  it('refuses a replay through a blocked webhook', () => {
    expect(canRetryDelivery({ status: 'FAILED', event_type: 'order.placed', schema_version: 1 }, webhook({ is_blocked: true }))).toBe(false);
    expect(canRetryDelivery({ status: 'FAILED', event_type: 'order.placed', schema_version: 1 }, null)).toBe(false);
  });

  /** Derived from the generated enum, so a backend rename breaks the build. */
  it('derives the status names from the generated enum', () => {
    expect(WEBHOOK_DELIVERY_STATUS_NAMES).toEqual([
      'PENDING',
      'DELIVERED',
      'FAILED',
      'EXHAUSTED',
      'CANCELLED',
    ]);
  });

});

function webhook(overrides: Partial<Webhook> = {}): Webhook {
  return {
    id: 3,
    url: 'https://example.com/hook',
    events: ['order.placed'],
    is_active: 1,
    is_blocked: false,
    block_reason: null,
    consecutive_failures: 0,
    failure_started_at: null,
    disabled_at: null,
    secret_last_rotated_at: null,
    last_triggered_at: null,
    last_status_code: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  };
}

function delivery() {
  return {
    id: 'dlv_01HT',
    event_type: 'order.placed',
    schema_version: 1,
    occurred_at: null,
    payload: {},
    status: 'FAILED',
    http_status_code: 500,
    response_body: null,
    last_error: null,
    attempt_count: 2,
    manual_replay_count: 0,
    next_retry_at: null,
    delivered_at: null,
    exhausted_at: null,
    created_at: null,
  };
}

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  });
}
