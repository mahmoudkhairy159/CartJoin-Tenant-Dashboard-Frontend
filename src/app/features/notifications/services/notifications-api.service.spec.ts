import { provideHttpClient } from '@angular/common/http';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { MyNotification } from '../models/notification.model';
import { NotificationsApiService } from './notifications-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('NotificationsApiService', () => {
  let service: NotificationsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificationsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the eight paths and verbs declared in Modules/Notification/routes/tenant-api.php', () => {
    service.listMine().subscribe();
    expectOne('/notifications?page=1&per_page=15', 'GET').flush(inboxPage());

    service.showMine(7).subscribe();
    expectOne('/notifications/7', 'GET').flush(envelope(row()));

    service.markMineAsRead(7).subscribe();
    expectOne('/notifications/7/mark-as-read', 'POST').flush(envelope(row({ is_read: true })));

    service.markAllMineAsRead().subscribe();
    expectOne('/notifications/mark-all-as-read', 'POST').flush(envelope({ count: 3 }));

    service.topics().subscribe();
    expectOne('/notifications/topics', 'GET').flush(envelope({ items: [] }));

    service.subscriptions().subscribe();
    expectOne('/notifications/subscriptions', 'GET').flush(envelope({ items: [] }));

    service.subscribe({ topic_key: 'orders' }).subscribe();
    expectOne('/notifications/topics/subscribe', 'POST').flush(
      envelope({ topic_key: 'orders', was_already_subscribed: false }),
    );

    service.unsubscribe({ topic_key: 'orders' }).subscribe();
    expectOne('/notifications/topics/unsubscribe', 'POST').flush(
      envelope({ topic_key: 'orders', was_subscribed: true }),
    );
  });

  /**
   * `Shared\NotificationCollection` paginates as `data.items[]`, not the
   * `data.data[]` the rest of the API uses. `ApiClient` normalizes both, and
   * this asserts the `items` branch specifically.
   */
  it('normalizes the items-shaped collection into a page', () => {
    let page: Paginated<MyNotification> | undefined;
    service.listMine().subscribe((value) => (page = value));

    http.expectOne((request) => request.url === apiUrl('/notifications')).flush(inboxPage());

    expect(page?.items).toHaveLength(1);
    expect(page?.pagination.total).toBe(1);
  });

  it('emits only the keys NotificationIndexRequest validates', () => {
    service
      .listMine({ page: 2, per_page: 25, search: 'refund', read: 0, channel: 'email' })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('/notifications'));
    const params = request.request.params;

    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('refund');
    expect(params.get('read')).toBe('0');
    expect(params.get('channel')).toBe('email');
    // Recipient scoping is implicit in the token; these are admin-surface keys.
    expect(params.has('userId')).toBe(false);
    expect(params.has('userType')).toBe(false);
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

    request.flush(inboxPage());
  });

  it('omits unset filters entirely rather than sending empty values', () => {
    service.listMine().subscribe();

    const params = http.expectOne((r) => r.url === apiUrl('/notifications')).request.params;

    expect(params.has('search')).toBe(false);
    expect(params.has('read')).toBe(false);
    expect(params.has('channel')).toBe(false);
    expect(params.has('status')).toBe(false);

    http.expectNone(() => false);
    http.match(() => true).forEach((request) => request.flush(inboxPage()));
  });

  it('skips the global loading bar for a background poll only', () => {
    service.listMine({}, { background: true }).subscribe();
    const background = http.expectOne((r) => r.url === apiUrl('/notifications'));
    expect([...background.request.context.keys()]).toContain(SKIP_GLOBAL_LOADING);
    background.flush(inboxPage());

    service.listMine().subscribe();
    const foreground = http.expectOne((r) => r.url === apiUrl('/notifications'));
    expect([...foreground.request.context.keys()]).not.toContain(SKIP_GLOBAL_LOADING);
    foreground.flush(inboxPage());
  });

  function expectOne(path: string, method: string) {
    const [url] = path.split('?');
    const request = http.expectOne((r) => r.url === apiUrl(url!) && r.method === method);
    return request;
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function row(overrides: Partial<ReturnType<typeof baseRow>> = {}) {
  return { ...baseRow(), ...overrides };
}

function baseRow() {
  return {
    id: 7,
    title: 'Order refunded',
    message: 'Order #1042 was refunded.',
    type: 'order',
    channel: 'database',
    status: 'sent',
    data: {},
    is_read: false,
    read_at: null,
    sent_at: '2026-09-01T10:00:00+00:00',
    created_at: '2026-09-01T10:00:00+00:00',
  };
}

function inboxPage() {
  return envelope({
    items: [baseRow()],
    pagination: {
      current_page: 1,
      per_page: 15,
      total: 1,
      last_page: 1,
      from: 1,
      to: 1,
    },
  });
}
