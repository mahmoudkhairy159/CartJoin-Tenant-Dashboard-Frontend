import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { DashboardWidgetsApiService } from './dashboard-widgets-api.service';
import {
  DASHBOARD_WIDGET_KEYS,
  DASHBOARD_WIDGET_PERIODS,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
} from '../models/dashboard-widget.model';
import { apiUrl } from '../../../../testing/api-url';

describe('DashboardWidgetsApiService', () => {
  let service: DashboardWidgetsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DashboardWidgetsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests every key the tenant guard registers', () => {
    for (const key of DASHBOARD_WIDGET_KEYS) {
      service.widget(key).subscribe();

      const request = http.expectOne((r) => r.url === apiUrl(`/dashboard/widgets/${key}`));
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('period')).toBe('today');
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(envelope(widget(key, 'today')));
    }
  });

  it('sends each period the request rule allows', () => {
    for (const period of DASHBOARD_WIDGET_PERIODS) {
      service.widget('overview', period).subscribe();

      const request = http.expectOne((r) => r.url === apiUrl('/dashboard/widgets/overview'));
      expect(request.request.params.get('period')).toBe(period);
      request.flush(envelope(widget('overview', period)));
    }
  });

  /**
   * `DashboardService::widget()` 404s an unknown key or period, so issuing the
   * request would only buy a round trip to learn what the closed sets already
   * say. The union makes this unreachable from typed code; the guard covers a
   * value that arrived from outside it.
   */
  it('rejects an out-of-contract key without issuing a request', () => {
    let error: ApiError | undefined;
    service
      .widget('top_tenants' as DashboardWidgetKey)
      .subscribe({ error: (value: ApiError) => (error = value) });

    expect(error?.statusCode).toBe(404);
    http.expectNone(() => true);
  });

  it('rejects an out-of-contract period without issuing a request', () => {
    let error: ApiError | undefined;
    service
      .widget('overview', '90d' as DashboardWidgetPeriod)
      .subscribe({ error: (value: ApiError) => (error = value) });

    expect(error?.statusCode).toBe(404);
    http.expectNone(() => true);
  });

  it('skips the global loading bar only for a background refresh', () => {
    service.widget('overview', 'today', { background: true }).subscribe();
    const background = http.expectOne((r) => r.url === apiUrl('/dashboard/widgets/overview'));
    expect([...background.request.context.keys()]).toContain(SKIP_GLOBAL_LOADING);
    background.flush(envelope(widget('overview', 'today')));

    service.widget('overview').subscribe();
    const foreground = http.expectOne((r) => r.url === apiUrl('/dashboard/widgets/overview'));
    expect([...foreground.request.context.keys()]).not.toContain(SKIP_GLOBAL_LOADING);
    foreground.flush(envelope(widget('overview', 'today')));
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function widget(key: DashboardWidgetKey, period: DashboardWidgetPeriod) {
  return {
    key,
    period,
    available: true,
    data: { revenue: '1250.00', orders: 12 },
    generated_at: '2026-09-11T10:00:00+00:00',
    cache_ttl_seconds: 300,
  };
}
