import { Subscription } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { OrderStatus, isOrderStatus } from '@domain/enums/order-status';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { ChartColorRole } from '@shared/charts/chart-colors.util';
import {
  ChartAxisSeries,
  ChartAxisSpec,
  ChartComponent,
  ChartTooltipFormatter,
  ChartValueSeries,
} from '@shared/components/chart/chart.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime, normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';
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
  readonly refreshing?: boolean;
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
    ActionButtonComponent,
    MoneyPipe,
    BidiTranslateComponent,
    RouterLink,
    MatButtonToggleModule,
    MatProgressBarModule,
    TranslatePipe,
    ChartComponent,
    DashboardTileComponent,
    DataTableCellDirective,
    DataTableComponent,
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
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly periods = DASHBOARD_WIDGET_PERIODS;

  /**
   * Where each extract tile's "View all" goes.
   *
   * Every one is gated on its **destination's** key, never on `dashboard.show`
   * — an operator who may read the dashboard is not thereby allowed into the
   * product catalogue, the order list or the stock balances, and offering a
   * link that 403s is worse than offering none.
   */
  protected readonly productsLink = ['/products'] as const;
  protected readonly ordersLink = ['/orders'] as const;
  protected readonly inventoryBalancesLink = ['/inventory', 'balances'] as const;

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: the landing screen is not a filtered list view, and
   * `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardWidgetPeriod>(DEFAULT_DASHBOARD_WIDGET_PERIOD);

  private readonly state = signal<DashboardWidgetState>(INITIAL_STATE);

  protected readonly status = computed<DashboardTileStatus>(() => this.state().status);
  protected readonly refreshing = computed(() => this.state().refreshing ?? false);
  protected readonly errorMessage = computed(() => this.state().errorMessage);
  protected readonly isLoading = computed(() => this.state().status === 'loading');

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

  /**
   * The two dashboard extracts render through the shared `app-data-table`, so
   * they collapse into stacked cards on a phone like every other table. Both
   * are `[rows]`, not `[data]`: the payload is the whole extract, so there is
   * no page to turn. The identity column carries the `reference`, which is what
   * links the row out — the table wraps the cell in the anchor itself.
   */
  protected readonly topProductColumns = translatedComputed<
    readonly DataTableColumn<DashboardTopProduct>[]
  >(() => [
    {
      key: 'name',
      header: this.i18n.instant('page.dashboard.topProducts.product'),
      reference: (row) => ({ type: 'product', id: row.product_id }),
    },
    { key: 'sku', header: this.i18n.instant('page.dashboard.topProducts.sku') },
    {
      key: 'quantity',
      header: this.i18n.instant('page.dashboard.topProducts.units'),
      align: 'end',
    },
    {
      key: 'revenue',
      header: this.i18n.instant('page.dashboard.topProducts.revenue'),
      align: 'end',
    },
  ]);

  protected readonly recentOrderColumns = translatedComputed<
    readonly DataTableColumn<DashboardRecentOrder>[]
  >(() => [
    {
      key: 'order_number',
      header: this.i18n.instant('page.dashboard.recentOrders.order'),
      reference: (row) => ({ type: 'order', id: row.id }),
    },
    { key: 'created_at', header: this.i18n.instant('page.dashboard.recentOrders.placedAt') },
    { key: 'customer_name', header: this.i18n.instant('page.dashboard.recentOrders.customer') },
    { key: 'status', header: this.i18n.instant('page.dashboard.recentOrders.status') },
    {
      key: 'grand_total',
      header: this.i18n.instant('page.dashboard.recentOrders.total'),
      align: 'end',
    },
  ]);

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
   * Revenue as a smooth line, order volume as columns on the opposite axis.
   *
   * Colours are semantic roles resolved inside `app-chart` from the
   * application's own tokens, so the chart follows a theme change and never
   * introduces a second palette.
   *
   * The plotted `y` is `Number(revenue)` — a pixel position needs a float — but
   * the tooltip formats from the original string, so no rounded money is ever
   * shown.
   */
  protected readonly revenueSeries = computed<ChartAxisSeries>(() => [
    {
      name: this.i18n.instant('page.dashboard.chart.revenue'),
      type: 'line',
      data: this.series().map((point) => Number(point.revenue)),
    },
    {
      name: this.i18n.instant('page.dashboard.chart.orders'),
      type: 'column',
      data: this.series().map((point) => point.orders),
    },
  ]);
  protected readonly revenueCategories = computed(() =>
    this.series().map((point) => this.bucketLabel(point.bucket)),
  );
  protected readonly revenueColors: readonly ChartColorRole[] = ['primary', 'muted'];
  /** Compact scale ticks; the summary does not supply a currency code. */
  protected readonly revenueAxis: ChartAxisSpec = {
    formatter: (value) =>
      new Intl.NumberFormat(this.i18n.language(), {
        notation: 'compact',
        maximumFractionDigits: 1,
        numberingSystem: 'latn',
      }).format(value),
  };
  protected readonly revenueCurves: ('smooth' | 'straight')[] = ['smooth', 'straight'];
  protected readonly revenueTickAmount = computed(() =>
    Math.min(6, Math.max(1, this.series().length - 1)),
  );
  protected readonly ordersAxis: ChartAxisSpec = {
    decimalsInFloat: 0,
    formatter: (value) =>
      new Intl.NumberFormat(this.i18n.language(), {
        maximumFractionDigits: 0,
        numberingSystem: 'latn',
      }).format(value),
  };
  /** Revenue from the unparsed string; orders as the plain count. */
  protected readonly revenueTooltip = computed<ChartTooltipFormatter>(() => {
    const revenueLabels = this.series().map((point) => point.revenue);
    return (value, { seriesIndex, dataPointIndex }) =>
      seriesIndex === 0
        ? formatMoney(revenueLabels[dataPointIndex], this.i18n.language())
        : new Intl.NumberFormat(this.i18n.language(), {
            maximumFractionDigits: 0,
            numberingSystem: 'latn',
          }).format(value);
  });

  /** The pipeline: one slice per status the period produced, heaviest first. */
  protected readonly statusSeries = computed<ChartValueSeries>(() =>
    this.statusSlices().map((slice) => slice.count),
  );
  protected readonly statusLabelsList = computed(() =>
    this.statusSlices().map((slice) => this.statusLabel(slice.status)),
  );
  protected readonly statusRoles = computed<readonly ChartColorRole[]>(() =>
    this.statusSlices().map((slice) => this.statusRole(slice.status)),
  );

  protected readonly rankedStatuses = computed(() =>
    [...this.statusSlices()].sort((a, b) => b.count - a.count),
  );
  protected readonly statusTotal = computed(() =>
    this.statusSlices().reduce((sum, slice) => sum + slice.count, 0),
  );
  protected readonly topProductMaximum = computed(() =>
    Math.max(1, ...this.topProducts().map((product) => product.quantity)),
  );
  protected readonly metricDestination = (
    id: MetricCard['id'],
  ): { route: readonly string[]; permission: PermissionKey; label: string } => {
    if (id === 'customers' || id === 'new_customers')
      return {
        route: ['/users'],
        permission: DASHBOARD_PERMISSIONS.users,
        label: 'users.list.title',
      };
    if (id === 'products')
      return {
        route: this.productsLink,
        permission: DASHBOARD_PERMISSIONS.products,
        label: 'nav.products',
      };
    if (id === 'low_stock')
      return {
        route: this.inventoryBalancesLink,
        permission: DASHBOARD_PERMISSIONS.inventoryBalances,
        label: 'page.dashboard.lowStock.viewAll',
      };
    return {
      route: this.ordersLink,
      permission: DASHBOARD_PERMISSIONS.orders,
      label: 'page.dashboard.recentOrders.viewAll',
    };
  };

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
      ? `${String(date.getHours()).padStart(2, '0')}h`
      : new Intl.DateTimeFormat(this.locale, {
          day: 'numeric',
          month: 'short',
          numberingSystem: 'latn',
        }).format(date);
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

  /**
   * Donut slice role, from the chip variant, so both agree on meaning.
   * Adjacent pipeline stages take distinct roles (processing → primary,
   * shipped → info) so neighbouring slices never share a hue; each slice is
   * also labelled in the legend, so colour never carries the meaning alone.
   */
  private statusRole(status: string): ChartColorRole {
    if (!isOrderStatus(status)) {
      return 'primary';
    }

    switch (status) {
      case OrderStatus.DELIVERED:
        return 'positive';
      case OrderStatus.CANCELLED:
      case OrderStatus.REFUND_REQUESTED:
        return 'negative';
      case OrderStatus.PENDING:
        return 'warning';
      case OrderStatus.REFUNDED:
        return 'muted';
      case OrderStatus.SHIPPED:
        return 'info';
      default:
        return 'primary';
    }
  }

  /** An order's timestamp, in the operator's zone. */
  protected orderDate(value: string): string {
    return formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue());
  }

  /** `generated_at` is an ISO-8601 UTC timestamp; render it in the local zone. */
  protected generatedAt(): string {
    const value = this.state().widget?.generated_at;
    if (typeof value !== 'string' || !value) return this.emptyValue();
    const date = new Date(normalizeBackendUtc(value));
    if (Number.isNaN(date.getTime())) return this.emptyValue();
    const today = new Date();
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate();
    return new Intl.DateTimeFormat(this.i18n.language(), {
      ...(sameDay ? {} : ({ day: 'numeric', month: 'short', year: 'numeric' } as const)),
      hour: '2-digit',
      minute: '2-digit',
      numberingSystem: 'latn',
    }).format(date);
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

  private widgetRequest?: Subscription;

  private load(options: { background?: boolean } = {}): void {
    this.widgetRequest?.unsubscribe();
    const previous = this.state();
    this.state.set(previous.status === 'ready'
      ? { ...previous, refreshing: true }
      : INITIAL_STATE);

    this.widgetRequest = this.api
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
