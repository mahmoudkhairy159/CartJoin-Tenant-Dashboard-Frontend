import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import {
  ApexAxisChartSeries,
  ApexChart,
  ApexDataLabels,
  ApexFill,
  ApexGrid,
  ApexLegend,
  ApexMarkers,
  ApexNonAxisChartSeries,
  ApexPlotOptions,
  ApexStroke,
  ApexTheme,
  ApexTooltip,
  ApexXAxis,
  ApexYAxis,
  NgApexchartsModule,
} from 'ng-apexcharts';
import { catchError, of, tap } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ThemeService } from '@core/preferences/theme.service';
import { OrderStatus, isOrderStatus } from '@domain/enums/order-status';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { orderStatusVariant, paymentStatusVariant } from '../orders/pages/order-views';
import {
  DashboardTileComponent,
  DashboardTileStatus,
} from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_WIDGET_PERIODS,
  DEFAULT_DASHBOARD_WIDGET_PERIOD,
  DashboardLowStockItem,
  DashboardOrderStatusSlice,
  DashboardRecentOrder,
  DashboardRevenuePoint,
  DashboardSummary,
  DashboardSummaryMetrics,
  DashboardTopProduct,
  DashboardWidget,
  DashboardWidgetPeriod,
} from './models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './services/dashboard-widgets-api.service';

/**
 * The screen's lifecycle.
 *
 * - `loading` — the skeleton.
 * - `ready` — `available: true`, data rendered.
 * - `unavailable` — `available: false`, an **in-band** state, not an error.
 * - `hidden` — a **404**: the key left the server-side registry. Degrade to
 *   nothing at all rather than a crashed dashboard.
 * - `error` — anything else: an inline error with a retry.
 */
interface DashboardWidgetState {
  readonly status: DashboardTileStatus;
  readonly widget: DashboardWidget | null;
  readonly errorMessage: string;
}

/** One row of the "needs attention" queue: a counter that leads somewhere. */
interface AttentionItem {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly count: number | null;
  readonly tone: 'danger' | 'warning' | 'neutral';
  readonly link: readonly string[];
  readonly permission: PermissionKey;
}

/** One KPI card. */
interface MetricCard {
  readonly id: keyof DashboardSummaryMetrics;
  readonly labelKey: string;
  readonly value: string;
  readonly icon: string;
  readonly tone: 'neutral' | 'success' | 'warning' | 'danger';
  /** Whether the figure moves with the period toggle; drives the hint copy. */
  readonly periodScoped: boolean;
  /** Money renders left-to-right even in Arabic. */
  readonly valueDir: 'ltr' | 'auto';
}

/**
 * The chart option shapes, spelled out rather than left to inference.
 *
 * `apx-chart` takes one input per option group, so the component hands it a
 * typed bag; an object literal would widen `'area'` to `string` and fail the
 * template's type check.
 */
interface RevenueChartOptions {
  readonly series: ApexAxisChartSeries;
  readonly chart: ApexChart;
  readonly theme: ApexTheme;
  readonly colors: string[];
  readonly stroke: ApexStroke;
  readonly fill: ApexFill;
  readonly dataLabels: ApexDataLabels;
  readonly grid: ApexGrid;
  readonly markers: ApexMarkers;
  readonly legend: ApexLegend;
  readonly xaxis: ApexXAxis;
  readonly yaxis: ApexYAxis[];
  readonly tooltip: ApexTooltip;
}

interface PipelineChartOptions {
  readonly series: ApexNonAxisChartSeries;
  readonly labels: string[];
  readonly chart: ApexChart;
  readonly theme: ApexTheme;
  readonly colors: string[];
  readonly stroke: ApexStroke;
  readonly dataLabels: ApexDataLabels;
  readonly legend: ApexLegend;
  readonly plotOptions: ApexPlotOptions;
}

const JUMP_LINK_LIMIT = 8;

const INITIAL_STATE: DashboardWidgetState = {
  status: 'loading',
  widget: null,
  errorMessage: 'errors.generic',
};

/** Icon per metric, so the KPI cards and the attention queue agree visually. */
const METRIC_ICONS: Partial<Record<keyof DashboardSummaryMetrics, string>> = {
  revenue: 'ri-money-dollar-circle-line',
  orders: 'ri-shopping-bag-3-line',
  aov: 'ri-bar-chart-box-line',
  new_customers: 'ri-user-add-line',
  customers: 'ri-group-line',
  open_orders: 'ri-time-line',
  low_stock: 'ri-alert-line',
  products: 'ri-price-tag-3-line',
  open_support_tickets: 'ri-customer-service-2-line',
  pending_returns: 'ri-arrow-go-back-line',
  failed_payments: 'ri-bank-card-line',
};

/** The fallback keeps a new metric renderable before it has an icon. */
const FALLBACK_METRIC_ICON = 'ri-bar-chart-2-line';

/**
 * The four in-flight statuses, as a **categorical** scale.
 *
 * Delivered, cancelled, pending and refunded carry meaning and take the
 * semantic tokens, so a slice matches its chip. These four do not: they are
 * stages, and giving them all the one neutral accent made four slices of the
 * donut indistinguishable from each other. Distinct hues are the point here,
 * and they are data colours rather than UI roles — each slice is labelled in
 * the legend, so colour is never the only thing carrying the meaning.
 */
const IN_FLIGHT_SLICE_COLORS: Record<
  Extract<OrderStatus, 'confirmed' | 'processing' | 'shipped' | 'refund_requested'>,
  string
> = {
  confirmed: '#5761d6',
  processing: '#2d9cdb',
  shipped: '#00a3a3',
  refund_requested: '#b45309',
};

/** An icon for a metric, or the neutral chart glyph if it has none yet. */
function metricIcon(metric: keyof DashboardSummaryMetrics): string {
  return METRIC_ICONS[metric] ?? FALLBACK_METRIC_ICON;
}

/**
 * The landing screen, over the tenant half of `Modules/Dashboard/`.
 *
 * **One request, not seven.** The tenant guard exposes seven widget keys, and
 * six of them are `array_intersect_key` slices of the same `tenantMetrics()`
 * result. The seventh, `summary`, is the composite this screen was rebuilt on:
 * `DashboardRepository::tenantSummary()` answers the counters *plus* a
 * gap-filled revenue series, the period's order-status breakdown, top products,
 * recent orders and the items behind the low-stock counter — in one response,
 * one cache entry and one loading state.
 *
 * The layout follows what an operator actually asks the screen:
 *
 * 1. *How is the store doing?* — four period-scoped figures, money first.
 * 2. *What is the trend?* — revenue and order volume over the period.
 * 3. *Where are my orders?* — the pipeline by status.
 * 4. *What needs me now?* — current-state counts that mean work is waiting,
 *    each linking to the screen that clears it.
 * 5. *What is selling, what just happened, what is running out* — three short
 *    lists, each row a link to the record.
 *
 * **Money stays a string.** `revenue`, `aov`, a line total and an order total
 * all reach the DOM byte-for-byte. The only place a number is derived from one
 * is the chart, where a pixel position needs a float; the tooltip still shows
 * the original string, so nothing rounded is ever displayed.
 *
 * **Period-scoped and current-state figures are never mixed silently.** A card
 * says which it is, because a period toggle over unlabelled numbers implies
 * they all moved. `revenue`, `orders`, `aov`, `new_customers` and
 * `failed_payments` follow the toggle; open orders, low stock, products,
 * pending returns, open tickets and the recent-order feed do not.
 *
 * **No auto-refresh.** The server caches for `cache_ttl_seconds` (300); refresh
 * is manual and opts out of the global loading bar.
 *
 * **Every link is gated on its destination key**, never on `dashboard.show` —
 * the widgets are telemetry, and an operator holding `dashboard.show` alone
 * must not be offered a link that will 403.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    MoneyPipe,
    RouterLink,
    MatButtonToggleModule,
    MatProgressBarModule,
    NgApexchartsModule,
    TranslatePipe,
    DashboardTileComponent,
    EmptyStateComponent,
    EntityLinkComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly api = inject(DashboardWidgetsApiService);
  private readonly i18n = inject(I18nService);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly periods = DASHBOARD_WIDGET_PERIODS;

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: the landing screen is not a filtered list view, and
   * `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardWidgetPeriod>(DEFAULT_DASHBOARD_WIDGET_PERIOD);

  private readonly state = signal<DashboardWidgetState>(INITIAL_STATE);

  protected readonly status = computed<DashboardTileStatus>(() => this.state().status);
  protected readonly errorMessage = computed(() => this.state().errorMessage);
  protected readonly isLoading = computed(() => this.state().status === 'loading');

  /** The signed-in operator's first name for the greeting. */
  protected readonly greetingName = computed(() => {
    const name = this.session.tenantAdmin()?.name?.trim() ?? '';
    return name.split(/\s+/)[0] || null;
  });

  /**
   * Permission-filtered shortcuts, rendered as a compact chip strip under the
   * header instead of a card grid: one glance, one click, no scrolling.
   */
  protected readonly jumpLinks = computed(() =>
    flattenNavLinks(NAV_ITEMS)
      .filter((link) => link.route !== '/dashboard')
      .filter((link) => this.canSee(link))
      .slice(0, JUMP_LINK_LIMIT),
  );

  // ------------------------------------------------------------------
  // Payload slices
  // ------------------------------------------------------------------

  private readonly summary = computed<DashboardSummary | null>(() => {
    const state = this.state();
    return state.status === 'ready' && state.widget
      ? (state.widget.data as DashboardSummary)
      : null;
  });

  private readonly metrics = computed<DashboardSummaryMetrics | null>(
    () => this.summary()?.metrics ?? null,
  );

  protected readonly series = computed<readonly DashboardRevenuePoint[]>(
    () => this.summary()?.revenue_series ?? [],
  );

  protected readonly statusSlices = computed<readonly DashboardOrderStatusSlice[]>(
    () => this.summary()?.order_status ?? [],
  );

  protected readonly topProducts = computed<readonly DashboardTopProduct[]>(
    () => this.summary()?.top_products ?? [],
  );

  protected readonly recentOrders = computed<readonly DashboardRecentOrder[]>(
    () => this.summary()?.recent_orders ?? [],
  );

  protected readonly lowStockItems = computed<readonly DashboardLowStockItem[]>(
    () => this.summary()?.low_stock_items ?? [],
  );

  /** A gap-filled series is all zeros for a quiet store; that is an empty chart. */
  protected readonly hasSeries = computed(() =>
    this.series().some((point) => point.orders > 0 || Number(point.revenue) > 0),
  );

  /**
   * The four figures a store leads with, all of them period-scoped so the
   * toggle above them means the same thing for every card.
   */
  protected readonly heroCards = computed<readonly MetricCard[]>(() => {
    const data = this.metrics();

    return [
      this.card('revenue', 'success', this.money(data?.revenue), true, 'ltr'),
      this.card('orders', 'neutral', this.counter(data?.orders), true),
      this.card('aov', 'neutral', this.money(data?.aov), true, 'ltr'),
      this.card('new_customers', 'neutral', this.counter(data?.new_customers), true),
    ];
  });

  /** Current-state totals, for context rather than action. */
  protected readonly stateCards = computed<readonly MetricCard[]>(() => {
    const data = this.metrics();

    return [
      this.card('products', 'neutral', this.counter(data?.products), false),
      this.card('customers', 'neutral', this.counter(data?.customers), false),
      this.card('open_orders', 'warning', this.counter(data?.open_orders), false),
      this.card('low_stock', this.tone(data?.low_stock), this.counter(data?.low_stock), false),
    ];
  });

  /**
   * The actionable subset: current-state counts that mean work is waiting. A
   * zero count is dropped — an empty queue is the good outcome and says more by
   * being empty than by listing five zeros.
   */
  protected readonly attention = computed<readonly AttentionItem[]>(() => {
    const data = this.metrics();
    const items: readonly AttentionItem[] = [
      {
        id: 'open_orders',
        icon: metricIcon('open_orders'),
        labelKey: 'page.dashboard.widgets.metrics.open_orders',
        count: data?.open_orders ?? null,
        tone: 'warning',
        link: ['/orders'],
        permission: DASHBOARD_PERMISSIONS.orders,
      },
      {
        id: 'low_stock',
        icon: metricIcon('low_stock'),
        labelKey: 'page.dashboard.widgets.metrics.low_stock',
        count: data?.low_stock ?? null,
        tone: 'danger',
        link: ['/inventory/balances'],
        permission: DASHBOARD_PERMISSIONS.inventoryBalances,
      },
      {
        id: 'pending_returns',
        icon: metricIcon('pending_returns'),
        labelKey: 'page.dashboard.widgets.metrics.pending_returns',
        count: data?.pending_returns ?? null,
        tone: 'warning',
        link: ['/returns'],
        permission: DASHBOARD_PERMISSIONS.returns,
      },
      {
        id: 'failed_payments',
        icon: metricIcon('failed_payments'),
        labelKey: 'page.dashboard.widgets.metrics.failed_payments',
        count: data?.failed_payments ?? null,
        tone: 'danger',
        link: ['/payments'],
        permission: DASHBOARD_PERMISSIONS.payments,
      },
      {
        id: 'open_support_tickets',
        icon: metricIcon('open_support_tickets'),
        labelKey: 'page.dashboard.widgets.metrics.open_support_tickets',
        count: data?.open_support_tickets ?? null,
        tone: 'neutral',
        link: ['/support-tickets'],
        permission: DASHBOARD_PERMISSIONS.supportTickets,
      },
    ];

    return items.filter((item) => (item.count ?? 0) > 0);
  });

  // ------------------------------------------------------------------
  // Charts
  // ------------------------------------------------------------------

  /**
   * Revenue as an area, order volume as columns on the opposite axis.
   *
   * Colours are read from the application's own semantic tokens rather than
   * hard-coded, so the chart follows a theme change and never introduces a
   * second palette. It depends on `theme.state()` for exactly that reason: the
   * signal changes after `body.dark-theme` is toggled, which is when the custom
   * properties resolve to their dark values.
   *
   * The plotted `y` is `Number(revenue)` — a pixel position needs a float — but
   * the tooltip formats from the original string, so no rounded money is ever
   * shown.
   */
  protected readonly revenueChart = computed<RevenueChartOptions>(() => {
    const points = this.series();
    const dark = this.theme.state().appearance === 'dark';
    const rtl = this.i18n.direction() === 'rtl';
    const revenueLabels = points.map((point) => point.revenue);

    return {
      series: [
        {
          name: this.i18n.instant('page.dashboard.chart.revenue'),
          type: 'area',
          data: points.map((point) => Number(point.revenue)),
        },
        {
          name: this.i18n.instant('page.dashboard.chart.orders'),
          type: 'column',
          data: points.map((point) => point.orders),
        },
      ],
      chart: {
        height: 320,
        type: 'line',
        toolbar: { show: false },
        background: 'transparent',
        fontFamily: 'inherit',
        animations: { enabled: !this.prefersReducedMotion() },
      },
      theme: { mode: dark ? 'dark' : 'light' },
      colors: [
        this.token('--appAccentFillColor', '#5761d6'),
        this.token('--appPositiveColor', '#0a6b5c'),
      ],
      stroke: { curve: 'smooth', width: [3, 0] },
      fill: {
        type: ['gradient', 'solid'],
        gradient: { opacityFrom: 0.35, opacityTo: 0.02, shadeIntensity: 1, stops: [0, 95] },
      },
      dataLabels: { enabled: false },
      grid: { borderColor: this.token('--appBorderColor', '#eef0f7'), strokeDashArray: 4 },
      markers: { size: 0, hover: { size: 5 } },
      legend: {
        position: 'top',
        horizontalAlign: rtl ? 'left' : 'right',
        markers: { shape: 'circle' },
      },
      xaxis: {
        categories: points.map((point) => this.bucketLabel(point.bucket)),
        tickAmount: Math.min(points.length, 8),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { rotate: 0, hideOverlappingLabels: true },
      },
      yaxis: [
        { seriesName: this.i18n.instant('page.dashboard.chart.revenue'), labels: { show: false } },
        {
          seriesName: this.i18n.instant('page.dashboard.chart.orders'),
          opposite: true,
          min: 0,
          labels: { formatter: (value: number) => String(Math.round(value)) },
        },
      ],
      tooltip: {
        shared: true,
        intersect: false,
        y: [
          {
            formatter: (_value: number, opts?: { dataPointIndex?: number }) =>
              revenueLabels[opts?.dataPointIndex ?? 0] ?? '—',
          },
          { formatter: (value: number) => String(value) },
        ],
      },
    };
  });

  /** The pipeline: one slice per status the period produced, heaviest first. */
  protected readonly statusChart = computed<PipelineChartOptions>(() => {
    const slices = this.statusSlices();
    const dark = this.theme.state().appearance === 'dark';

    return {
      series: slices.map((slice) => slice.count),
      labels: slices.map((slice) => this.statusLabel(slice.status)),
      chart: {
        type: 'donut',
        height: 300,
        background: 'transparent',
        fontFamily: 'inherit',
        animations: { enabled: !this.prefersReducedMotion() },
      },
      theme: { mode: dark ? 'dark' : 'light' },
      colors: slices.map((slice) => this.statusColor(slice.status)),
      stroke: { width: 0 },
      dataLabels: { enabled: false },
      legend: { position: 'bottom', itemMargin: { horizontal: 8, vertical: 4 } },
      plotOptions: {
        pie: {
          donut: {
            size: '68%',
            labels: {
              show: true,
              value: { fontSize: '22px', fontWeight: 600 },
              total: {
                show: true,
                label: this.i18n.instant('page.dashboard.chart.totalOrders'),
                formatter: () => String(slices.reduce((sum, slice) => sum + slice.count, 0)),
              },
            },
          },
        },
      },
    };
  });

  constructor() {
    this.load();
  }

  // ------------------------------------------------------------------
  // Interaction
  // ------------------------------------------------------------------

  /** `mat-button-toggle` hands back the raw value; the union keeps it honest. */
  protected selectPeriod(period: DashboardWidgetPeriod): void {
    if (period === this.period()) {
      return;
    }
    this.period.set(period);
    this.load();
  }

  /** Manual refresh, in the background — see the class doc on the cache TTL. */
  protected refresh(): void {
    this.load({ background: true });
  }

  protected retry(): void {
    this.load({ background: true });
  }

  // ------------------------------------------------------------------
  // Values
  // ------------------------------------------------------------------

  /**
   * A money field, verbatim. A non-string — a missing key, an upstream shape
   * change — renders the em-dash placeholder rather than `undefined`, and is
   * never coerced through a number.
   */
  protected money(value: string | undefined): string {
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** An integer counter, rendered as its own digits. */
  protected counter(value: number | undefined): string {
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : this.emptyValue();
  }

  /** A count of zero is calm; anything above it wants attention. */
  private tone(count: number | undefined): MetricCard['tone'] {
    return (count ?? 0) > 0 ? 'warning' : 'neutral';
  }

  private card(
    id: keyof DashboardSummaryMetrics,
    tone: MetricCard['tone'],
    value: string,
    periodScoped: boolean,
    valueDir: MetricCard['valueDir'] = 'auto',
  ): MetricCard {
    return {
      id,
      labelKey: `page.dashboard.widgets.metrics.${id}`,
      value,
      icon: metricIcon(id),
      tone,
      periodScoped,
      valueDir,
    };
  }

  /**
   * `bucket` is a label the server cut with `SUBSTR`, not a timestamp: a day is
   * `YYYY-MM-DD`, an hour `YYYY-MM-DD HH`. Rendered short, because a 31-point
   * axis has no room for a date.
   */
  protected bucketLabel(bucket: string): string {
    const [day, clock] = bucket.split(' ');
    const hourly = clock !== undefined;
    // An hourly bucket is `HH` or `HH:00`, depending on which expression cut
    // it server-side; accept either rather than depending on one of them.
    const time = hourly ? (clock.includes(':') ? clock : `${clock}:00`) : '00:00';
    const date = new Date(`${day}T${time}:00`);

    if (Number.isNaN(date.getTime())) {
      return bucket;
    }

    return hourly
      ? new Intl.DateTimeFormat(this.locale, { hour: 'numeric' }).format(date)
      : new Intl.DateTimeFormat(this.locale, { day: 'numeric', month: 'short' }).format(date);
  }

  /** An order status, through the orders feature's own vocabulary. */
  protected statusLabel(status: string): string {
    return isOrderStatus(status) ? this.i18n.instant(`orders.statuses.${status}`) : status;
  }

  /** The same variant the orders list uses, so a status reads alike everywhere. */
  protected statusVariant(status: string): StatusChipVariant {
    return isOrderStatus(status) ? orderStatusVariant(status) : 'neutral';
  }

  protected paymentVariant(status: string): StatusChipVariant {
    return paymentStatusVariant(status as Parameters<typeof paymentStatusVariant>[0]);
  }

  /** Donut slice colour, from the chip variant, so both agree on meaning. */
  private statusColor(status: string): string {
    if (!isOrderStatus(status)) {
      return this.token('--appAccentFillColor', '#5761d6');
    }

    // The four statuses that mean something get the semantic token, so a
    // delivered slice is the same green as a delivered chip.
    switch (status) {
      case OrderStatus.DELIVERED:
        return this.token('--appPositiveColor', '#0a6b5c');
      case OrderStatus.CANCELLED:
        return this.token('--appNegativeColor', '#c2185b');
      case OrderStatus.PENDING:
        return this.token('--appWarningColor', '#8a5a00');
      case OrderStatus.REFUNDED:
        return this.token('--appMutedColor', '#5b5b98');
      default:
        return IN_FLIGHT_SLICE_COLORS[status];
    }
  }

  /**
   * A semantic token's resolved value. ApexCharts paints on a canvas and cannot
   * read a custom property, so the value is resolved here — from the same
   * `styles/_tokens.scss` every other surface uses, rather than a second
   * palette living in TypeScript.
   */
  private token(name: string, fallback: string): string {
    const value = this.document.defaultView
      ?.getComputedStyle(this.document.body)
      .getPropertyValue(name)
      .trim();

    return value || fallback;
  }

  /**
   * Chart animation is the one piece of motion on this screen that CSS cannot
   * reach, so the query is asked here. `matchMedia` is feature-detected because
   * the test environment has no implementation of it, and a missing one means
   * "no stated preference", not "animate".
   */
  private prefersReducedMotion(): boolean {
    const view = this.document.defaultView;

    return typeof view?.matchMedia === 'function'
      ? view.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  }

  /** An order's timestamp, in the operator's zone. */
  protected orderDate(value: string): string {
    return formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue());
  }

  /** `generated_at` is an ISO-8601 UTC timestamp; render it in the local zone. */
  protected generatedAt(): string {
    const value = this.state().widget?.generated_at;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue())
      : this.emptyValue();
  }

  protected emptyValue(): string {
    return this.i18n.instant('page.dashboard.widgets.emptyValue');
  }

  protected canSee(link: FlatNavLink): boolean {
    return this.permissions.hasAny(this.session.tenantAdmin()?.role ?? null, link.permission);
  }

  /** Destination gate for links rendered inside control flow. */
  protected can(permission: PermissionKey): boolean {
    return this.permissions.hasAny(this.session.tenantAdmin()?.role ?? null, permission);
  }

  // ------------------------------------------------------------------
  // Loading
  // ------------------------------------------------------------------

  private load(options: { background?: boolean } = {}): void {
    if (!options.background) {
      this.state.set(INITIAL_STATE);
    }

    this.api
      .widget('summary', this.period(), options)
      .pipe(
        tap((widget) => {
          this.state.set({
            status: widget?.available === true ? 'ready' : 'unavailable',
            widget: widget ?? null,
            errorMessage: 'errors.generic',
          });
        }),
        catchError((error: ApiError) => {
          // 404 = the key is gone from `DashboardService::KEYS` — or, far more
          // likely, the deployment predates `summary`. It is **not** `hidden`:
          // that state renders nothing at all, which was right when a 404 lost
          // one tile of six, but one request now backs every tile and the
          // operator would face a blank page with nothing to read. `unavailable`
          // says so in each tile instead. Never sign the operator out; 403 is
          // toasted centrally and is a permission error, not a session error.
          this.state.set({
            status: error?.statusCode === 404 ? 'unavailable' : 'error',
            widget: null,
            errorMessage: error?.message || 'errors.generic',
          });
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
