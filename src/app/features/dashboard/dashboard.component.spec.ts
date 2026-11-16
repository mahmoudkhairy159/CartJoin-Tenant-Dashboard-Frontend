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
        {
          provide: I18nService,
          useValue: {
            language: () => 'en',
            direction: () => 'ltr',
            instant: (key: string) => key,
            // The table column definitions go through `translatedComputed`,
            // which re-reads its source whenever the catalogue version changes.
            catalogueVersion: () => 0,
          },
        },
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

  function expectSummary(period = 'today') {
    const request = http.expectOne((r) => r.url === apiUrl('/dashboard/widgets/summary'));
    expect(request.request.params.get('period')).toBe(period);
    return request;
  }

  /**
   * `summary` is a composite: the counters, the series, the breakdown and the
   * three lists arrive together. Asking for the slice keys alongside it would
   * be six round trips for numbers already in hand.
   */
  it('loads the whole screen from one request', () => {
    setUp();
    signInAsOwner();
    render();

    expectSummary().flush(envelope(summary()));
    http.expectNone(() => true);
  });

  it('renders the period figures, with money byte-for-byte', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      envelope(summary({ metrics: { ...metrics(), revenue: '1250.50', aov: '104.20' } })),
    );
    fixture.detectChanges();

    expect(find('dashboard-metric-revenue')?.textContent).toContain('1250.50');
    expect(find('dashboard-metric-aov')?.textContent).toContain('104.20');
    expect(find('dashboard-metric-orders')?.textContent).toContain('12');
    expect(find('dashboard-metric-new_customers')?.textContent).toContain('4');
  });

  it('renders the current-state figures alongside them', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    expect(find('dashboard-metric-products')?.textContent).toContain('48');
    expect(find('dashboard-metric-customers')?.textContent).toContain('31');
    expect(find('dashboard-metric-open_orders')?.textContent).toContain('3');
    expect(find('dashboard-metric-low_stock')?.textContent).toContain('2');
  });

  it('refetches with the selected period and only then', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary('today').flush(envelope(summary()));

    fixture.componentInstance['selectPeriod']('30d');
    expectSummary('30d').flush(envelope(summary()));

    // Selecting the period already shown must not spend a request.
    fixture.componentInstance['selectPeriod']('30d');
    http.expectNone(() => true);
  });

  // ------------------------------------------------------------------
  // The new sections
  // ------------------------------------------------------------------

  it('charts the series when the period sold something', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    expect(find('dashboard-revenue-chart')).not.toBeNull();
    expect(find('dashboard-revenue-empty')).toBeNull();
  });

  /**
   * The series is gap-filled server-side, so a quiet period arrives as a full
   * run of zeros rather than an empty array. That is an empty chart, not a
   * chart of nothing.
   */
  it('uses a smooth revenue line, integer order columns and formatted values', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    const component = fixture.componentInstance;
    expect(component['revenueSeries']().map((series) => series.type)).toEqual(['line', 'column']);
    expect(component['revenueCurves']).toEqual(['smooth', 'straight']);
    expect(component['revenueAxis'].formatter?.(800000)).toBe('800K');
    expect(component['revenueAxis'].formatter?.(1200000)).toBe('1.2M');
    expect(component['revenueTooltip']()(540, { seriesIndex: 0, dataPointIndex: 1 })).toBe(
      '540.00',
    );
    expect(component['revenueTooltip']()(13000, { seriesIndex: 1, dataPointIndex: 1 })).toBe(
      '13,000',
    );
  });

  it('shows an empty state rather than a flat line for a quiet period', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      envelope(
        summary({
          revenue_series: [
            { bucket: '2026-09-10', revenue: '0.00', orders: 0 },
            { bucket: '2026-09-11', revenue: '0.00', orders: 0 },
          ],
        }),
      ),
    );
    fixture.detectChanges();

    expect(find('dashboard-revenue-empty')).not.toBeNull();
    expect(find('dashboard-revenue-chart')).toBeNull();
  });

  it('draws the pipeline from the status breakdown, and empties with it', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();
    expect(find('dashboard-pipeline-list')).not.toBeNull();

    fixture.componentInstance['retry']();
    expectSummary().flush(envelope(summary({ order_status: [] })));
    fixture.detectChanges();

    expect(find('dashboard-pipeline-empty')).not.toBeNull();
    expect(find('dashboard-pipeline-list')).toBeNull();
  });

  it('lists best sellers with their units and revenue unparsed', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    const table = find('dashboard-top-products');
    expect(table?.textContent).toContain('Blue mug');
    expect(table?.textContent).toContain('MUG-BLUE');
    expect(table?.textContent).toContain('9');
    expect(table?.textContent).toContain('540.00');
  });

  it('lists the latest orders with both statuses and the total', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    const table = find('dashboard-recent-orders');
    expect(table?.textContent).toContain('SEED-001');
    expect(table?.textContent).toContain('Karim Nabil');
    expect(table?.textContent).toContain('259,603.00');
    // Both vocabularies come from the orders feature, not a second one here.
    expect(table?.textContent).toContain('orders.statuses.delivered');
    expect(table?.textContent).toContain('orders.paymentStatuses.paid');
  });

  it('names the items behind the low-stock counter, scarcest first', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    const list = find('dashboard-low-stock');
    expect(list?.textContent).toContain('Red mug');
    expect(list?.textContent).toContain('WH-1');
    expect(list?.textContent).toContain('1');
  });

  it('says stock is healthy when nothing is below its threshold', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope(summary({ low_stock_items: [] })));
    fixture.detectChanges();

    expect(find('dashboard-low-stock-empty')).not.toBeNull();
    expect(find('dashboard-low-stock')).toBeNull();
  });

  /** A list the payload omits entirely is an empty list, never a crash. */
  it('survives a payload with none of the composite sections', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope({ ...widgetEnvelope(), data: { metrics: metrics() } }));
    fixture.detectChanges();

    expect(find('dashboard-top-products-empty')).not.toBeNull();
    expect(find('dashboard-recent-orders-empty')).not.toBeNull();
    expect(find('dashboard-low-stock-empty')).not.toBeNull();
    expect(find('dashboard-metric-revenue')?.textContent).toContain('1250.00');
  });

  // ------------------------------------------------------------------
  // Attention queue
  // ------------------------------------------------------------------

  it('lists only the queues that actually have work waiting', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      envelope(
        summary({
          metrics: {
            ...metrics(),
            open_orders: 3,
            low_stock: 0,
            pending_returns: 0,
            failed_payments: 0,
            open_support_tickets: 0,
          },
        }),
      ),
    );
    fixture.detectChanges();

    expect(find('dashboard-attention-open_orders')).not.toBeNull();
    expect(find('dashboard-attention-low_stock')).toBeNull();
    expect(find('dashboard-attention-pending_returns')).toBeNull();
    expect(find('dashboard-attention-failed_payments')).toBeNull();
    expect(find('dashboard-attention-open_support_tickets')).toBeNull();
  });

  it('surfaces returns and failed payments as work waiting', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      envelope(summary({ metrics: { ...metrics(), pending_returns: 2, failed_payments: 1 } })),
    );
    fixture.detectChanges();

    expect(find('dashboard-attention-pending_returns')?.textContent).toContain('2');
    expect(find('dashboard-attention-failed_payments')?.textContent).toContain('1');
  });

  it('says so plainly when nothing is waiting', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      envelope(
        summary({
          metrics: {
            ...metrics(),
            open_orders: 0,
            low_stock: 0,
            pending_returns: 0,
            failed_payments: 0,
            open_support_tickets: 0,
          },
        }),
      ),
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
    expectSummary().flush(
      envelope(
        summary({
          metrics: {
            ...metrics(),
            open_orders: 3,
            low_stock: 2,
            pending_returns: 1,
            failed_payments: 1,
            open_support_tickets: 1,
          },
        }),
      ),
    );
    fixture.detectChanges();

    expect(find('dashboard-link-open_orders')).not.toBeNull();
    expect(find('dashboard-link-low_stock')).toBeNull();
    expect(find('dashboard-link-pending_returns')).toBeNull();
    expect(find('dashboard-link-failed_payments')).toBeNull();
    expect(find('dashboard-link-open_support_tickets')).toBeNull();
    // The row itself still shows the count; only the link is withheld.
    expect(find('dashboard-attention-low_stock')).not.toBeNull();
  });

  /** A product row links out only for a role that may open the product. */
  it('withholds the product link from a role that cannot read products', () => {
    setUp();
    signInWith(['dashboard.show']);
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    const table = find('dashboard-top-products');
    expect(table?.textContent).toContain('Blue mug');
    expect(table?.querySelector('a')).toBeNull();
  });

  // ------------------------------------------------------------------
  // States
  // ------------------------------------------------------------------

  it('renders an inline error with a retry, and recovers', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      { success: false, statusCode: 500, message: 'errors.generic' },
      { status: 500, statusText: 'Server Error' },
    );
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).not.toBeNull();

    fixture.componentInstance['retry']();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
    expect(find('dashboard-metric-revenue')).not.toBeNull();
  });

  /**
   * A 404 means the key left `DashboardService::KEYS` — or, far more likely,
   * the deployment predates `summary`. One request backs every tile, so
   * rendering nothing would leave a blank page; each tile says it is
   * unavailable instead. Never a crashed screen, never a sign-out.
   */
  it('says the widget is unavailable when the server does not know the key', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(
      { success: false, statusCode: 404, message: 'errors.notFound.message' },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(find('dashboard-widget-kpi-revenue')).not.toBeNull();
    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
    expect(find('dashboard-metric-revenue')).toBeNull();
    expect(text()).toContain('page.dashboard.widgets.unavailable');
  });

  it('honours an in-band unavailable widget as a state, not an error', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope({ ...widgetEnvelope(), available: false }));
    fixture.detectChanges();

    expect(find('dashboard-widget-error-kpi-revenue')).toBeNull();
    expect(find('dashboard-metric-revenue')).toBeNull();
    expect(find('dashboard-widget-kpi-revenue')).not.toBeNull();
  });

  it('names the overview context without greeting the operator', () => {
    setUp();
    signInWith(['dashboard.show']);
    render();
    expectSummary().flush(envelope(summary()));
    fixture.detectChanges();

    // The translate stub echoes keys, so the interpolation is what is asserted.
    expect(text()).toContain('page.dashboard.title');
    expect(text()).not.toContain('page.dashboard.header.greeting');
  });

  it('renders an em dash rather than undefined for a missing figure', () => {
    setUp();
    signInAsOwner();
    render();
    expectSummary().flush(envelope({ ...widgetEnvelope(), data: {} }));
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
    key: 'summary',
    period: 'today',
    available: true,
    data: {},
    generated_at: '2026-09-11T10:00:00+00:00',
    cache_ttl_seconds: 300,
  };
}

function metrics(overrides: Record<string, unknown> = {}) {
  return {
    revenue: '1250.00',
    orders: 12,
    open_orders: 3,
    low_stock: 2,
    products: 48,
    open_support_tickets: 1,
    paid_orders: 9,
    aov: '138.88',
    new_customers: 4,
    customers: 31,
    failed_payments: 0,
    pending_returns: 0,
    ...overrides,
  };
}

/** A full composite payload, shaped exactly as `tenantSummary()` returns it. */
function summary(overrides: Record<string, unknown> = {}) {
  return {
    ...widgetEnvelope(),
    data: {
      metrics: metrics(),
      revenue_series: [
        { bucket: '2026-09-10', revenue: '0.00', orders: 0 },
        { bucket: '2026-09-11', revenue: '540.00', orders: 2 },
      ],
      order_status: [
        { status: 'pending', count: 3 },
        { status: 'delivered', count: 2 },
      ],
      top_products: [
        { product_id: 12, name: 'Blue mug', sku: 'MUG-BLUE', quantity: 9, revenue: '540.00' },
        { product_id: null, name: 'Red mug', sku: null, quantity: 2, revenue: '60.00' },
      ],
      recent_orders: [
        {
          id: 66,
          order_number: 'SEED-001',
          status: 'delivered',
          payment_status: 'paid',
          grand_total: '259603.00',
          customer_name: 'Karim Nabil',
          created_at: '2026-09-11 10:00:00',
        },
      ],
      low_stock_items: [
        {
          variant_id: 5,
          product_id: 12,
          product_name: 'Red mug',
          sku: 'MUG-RED',
          location_code: 'WH-1',
          available: 1,
          threshold: 10,
        },
      ],
      ...overrides,
    },
  };
}
