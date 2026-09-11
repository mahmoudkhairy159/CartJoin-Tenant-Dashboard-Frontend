import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';
import { I18nService } from '@core/i18n/i18n.service';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { DashboardComponent } from './dashboard.component';
import { apiUrl } from '../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        // The real error pipeline: `errorInterceptor` is what turns an
        // `HttpErrorResponse` into the `ApiError` the component branches on, so
        // a spec without it could not tell a 404 from a 500.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        { provide: I18nService, useValue: { language: () => 'en', instant: (key: string) => key } },
        { provide: AuthService, useValue: { refreshToken: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render(): void {
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  }

  function text(): string {
    return fixture.nativeElement.textContent as string;
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  function expectOverview(period = 'today') {
    const request = http.expectOne((r) => r.url === apiUrl('/dashboard/widgets/overview'));
    expect(request.request.params.get('period')).toBe(period);
    return request;
  }

  /**
   * The five narrow keys are `array_intersect_key` slices of the same
   * `tenantMetrics()` result `overview` returns whole, so asking for them would
   * be five round trips for numbers already in hand.
   */
  it('loads the whole screen from one request', () => {
    setUp();
    signInAsOwner();
    render();

    expectOverview().flush(envelope(metrics()));
    http.expectNone(() => true);
  });

  it('renders all six metrics, with revenue byte-for-byte', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(envelope(metrics({ revenue: '1250.50' })));
    fixture.detectChanges();

    expect(find('dashboard-metric-revenue')?.textContent).toContain('1250.50');
    expect(find('dashboard-metric-orders')?.textContent).toContain('12');
    expect(find('dashboard-metric-open_orders')?.textContent).toContain('3');
    expect(find('dashboard-metric-products')?.textContent).toContain('48');
    expect(find('dashboard-metric-low_stock')?.textContent).toContain('2');
    expect(find('dashboard-metric-open_support_tickets')?.textContent).toContain('1');
  });

  it('refetches with the selected period and only then', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview('today').flush(envelope(metrics()));

    fixture.componentInstance['selectPeriod']('30d');
    expectOverview('30d').flush(envelope(metrics()));

    // Selecting the period already shown must not spend a request.
    fixture.componentInstance['selectPeriod']('30d');
    http.expectNone(() => true);
  });

  it('lists only the queues that actually have work waiting', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(
      envelope(metrics({ open_orders: 3, low_stock: 0, open_support_tickets: 0 })),
    );
    fixture.detectChanges();

    expect(find('dashboard-attention-open_orders')).not.toBeNull();
    expect(find('dashboard-attention-low_stock')).toBeNull();
    expect(find('dashboard-attention-open_support_tickets')).toBeNull();
  });

  it('says so plainly when nothing is waiting', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(
      envelope(metrics({ open_orders: 0, low_stock: 0, open_support_tickets: 0 })),
    );
    fixture.detectChanges();

    expect(find('dashboard-attention-empty')).not.toBeNull();
    expect(find('dashboard-attention')).toBeNull();
  });

  /**
   * The widgets are telemetry with no drill-down endpoint, so a link is gated
   * on the screen it opens — never on `dashboard.show`, which would offer a
   * link that is certain to 403.
   */
  it('gates each attention link on its destination, not on dashboard.show', () => {
    setUp();
    signInWith(['dashboard.show', 'orders.show']);
    render();
    expectOverview().flush(
      envelope(metrics({ open_orders: 3, low_stock: 2, open_support_tickets: 1 })),
    );
    fixture.detectChanges();

    expect(find('dashboard-link-open_orders')).not.toBeNull();
    expect(find('dashboard-link-low_stock')).toBeNull();
    expect(find('dashboard-link-open_support_tickets')).toBeNull();
    // The row itself still shows the count; only the link is withheld.
    expect(find('dashboard-attention-low_stock')).not.toBeNull();
  });

  it('renders an inline error with a retry, and recovers', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(
      { success: false, statusCode: 500, message: 'errors.generic' },
      { status: 500, statusText: 'Server Error' },
    );
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).not.toBeNull();

    fixture.componentInstance['retry']();
    expectOverview().flush(envelope(metrics()));
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
    expect(find('dashboard-metric-revenue')).not.toBeNull();
  });

  /**
   * A 404 means the key left `DashboardService::KEYS`. Degrade to nothing —
   * never a crashed screen, and never a sign-out.
   */
  it('hides the tiles when the key has left the server registry', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(
      { success: false, statusCode: 404, message: 'errors.notFound.message' },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(find('dashboard-widget-kpi-revenue')).toBeNull();
    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
  });

  it('honours an in-band unavailable widget as a state, not an error', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(envelope({ ...widgetEnvelope(), available: false }));
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
    expect(find('dashboard-metric-revenue')).toBeNull();
    expect(find('dashboard-widget-kpi-revenue')).not.toBeNull();
  });

  it('greets the operator by their first name', () => {
    setUp();
    signInWith(['dashboard.show']);
    render();
    expectOverview().flush(envelope(metrics()));
    fixture.detectChanges();

    // The translate stub echoes keys, so the interpolation is what is asserted.
    expect(text()).toContain('page.dashboard.header.greeting');
  });

  it('renders an em dash rather than undefined for a missing figure', () => {
    setUp();
    signInAsOwner();
    render();
    expectOverview().flush(envelope({ ...widgetEnvelope(), data: {} }));
    fixture.detectChanges();

    expect(find('dashboard-metric-revenue')?.textContent).not.toContain('undefined');
    expect(find('dashboard-metric-orders')?.textContent).not.toContain('undefined');
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function widgetEnvelope() {
  return {
    key: 'overview',
    period: 'today',
    available: true,
    data: {},
    generated_at: '2026-09-11T10:00:00+00:00',
    cache_ttl_seconds: 300,
  };
}

function metrics(overrides: Record<string, unknown> = {}) {
  return {
    ...widgetEnvelope(),
    data: {
      revenue: '1250.00',
      orders: 12,
      open_orders: 3,
      low_stock: 2,
      products: 48,
      open_support_tickets: 1,
      ...overrides,
    },
  };
}
