import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { ApiError } from '@core/models/api-error.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import {
  DashboardTileComponent,
  DashboardTileStatus,
} from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_WIDGET_PERIODS,
  DEFAULT_DASHBOARD_WIDGET_PERIOD,
  DashboardOverviewMetrics,
  DashboardWidget,
  DashboardWidgetCounter,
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
  readonly id: keyof DashboardOverviewMetrics;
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
const METRIC_ICONS: Record<keyof DashboardOverviewMetrics, string> = {
  revenue: 'ri-money-dollar-circle-line',
  orders: 'ri-shopping-bag-3-line',
  open_orders: 'ri-time-line',
  low_stock: 'ri-alert-line',
  products: 'ri-price-tag-3-line',
  open_support_tickets: 'ri-customer-service-2-line',
};

/**
 * The landing screen, over the tenant half of `Modules/Dashboard/`.
 *
 * **One request, not six.** The tenant guard exposes six widget keys, but
 * `DashboardService::slice()` builds the five narrow ones by
 * `array_intersect_key` over the same `tenantMetrics()` result that `overview`
 * returns whole. They are strict subsets, so fetching them would be five extra
 * round trips for numbers already in hand. The platform-admin dashboard fans out
 * because its keys are genuinely different queries; this one does not, and the
 * per-tile state machine is kept because the single request still has the same
 * five outcomes.
 *
 * **Money stays a string.** `revenue` reaches the DOM byte-for-byte and is never
 * coerced through a number.
 *
 * **Two of the six figures move with the period; four do not.** `revenue` and
 * `orders` are windowed by `paid_at`/`created_at`; open orders, low stock,
 * products and open tickets are current-state counts. The cards say which,
 * because a period toggle above unlabelled numbers implies they all moved.
 *
 * **No auto-refresh.** The server caches for `cache_ttl_seconds` (300); refresh
 * is manual and opts out of the global loading bar.
 *
 * **Every link is gated on its destination key**, never on `dashboard.show` —
 * the widgets are telemetry with no drill-down endpoint behind them.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    RouterLink,
    MatButtonToggleModule,
    MatProgressBarModule,
    TranslatePipe,
    DashboardTileComponent,
    EmptyStateComponent,
    StatCardComponent,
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
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: the landing screen is not a filtered list view, and
   * `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardWidgetPeriod>(DEFAULT_DASHBOARD_WIDGET_PERIOD);

  private readonly overview = signal<DashboardWidgetState>(INITIAL_STATE);

  protected readonly status = computed<DashboardTileStatus>(() => this.overview().status);
  protected readonly errorMessage = computed(() => this.overview().errorMessage);
  protected readonly isLoading = computed(() => this.overview().status === 'loading');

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

  /** The six KPI cards, in reading order: money, then volume, then health. */
  protected readonly cards = computed<readonly MetricCard[]>(() => {
    const data = this.data();

    return [
      this.card('revenue', 'success', this.revenue(data), 'ltr'),
      this.card('orders', 'neutral', this.counter(data, 'orders')),
      this.card('open_orders', 'warning', this.counter(data, 'open_orders')),
      this.card('products', 'neutral', this.counter(data, 'products')),
      this.card('low_stock', this.tone(data?.low_stock), this.counter(data, 'low_stock')),
      this.card(
        'open_support_tickets',
        this.tone(data?.open_support_tickets),
        this.counter(data, 'open_support_tickets'),
      ),
    ];
  });

  /**
   * The actionable subset: the three current-state counts that mean work is
   * waiting. A zero count is dropped — an empty queue is the good outcome and
   * says more by being empty than by listing three zeros.
   */
  protected readonly attention = computed<readonly AttentionItem[]>(() => {
    const data = this.data();
    const items: readonly AttentionItem[] = [
      {
        id: 'open_orders',
        icon: METRIC_ICONS.open_orders,
        labelKey: 'page.dashboard.widgets.metrics.open_orders',
        count: data?.open_orders ?? null,
        tone: 'warning',
        link: ['/orders'],
        permission: DASHBOARD_PERMISSIONS.orders,
      },
      {
        id: 'low_stock',
        icon: METRIC_ICONS.low_stock,
        labelKey: 'page.dashboard.widgets.metrics.low_stock',
        count: data?.low_stock ?? null,
        tone: 'danger',
        link: ['/inventory/balances'],
        permission: DASHBOARD_PERMISSIONS.inventoryBalances,
      },
      {
        id: 'open_support_tickets',
        icon: METRIC_ICONS.open_support_tickets,
        labelKey: 'page.dashboard.widgets.metrics.open_support_tickets',
        count: data?.open_support_tickets ?? null,
        tone: 'neutral',
        link: ['/support-tickets'],
        permission: DASHBOARD_PERMISSIONS.supportTickets,
      },
    ];

    return items.filter((item) => (item.count ?? 0) > 0);
  });

  constructor() {
    this.load();
  }

  // ------------------------------------------------------------------
  // Data
  // ------------------------------------------------------------------

  /** The overview payload, or null while the screen is anything but ready. */
  private data(): DashboardOverviewMetrics | null {
    const state = this.overview();
    return state.status === 'ready' && state.widget
      ? (state.widget.data as DashboardOverviewMetrics)
      : null;
  }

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
   * `revenue`, verbatim. A non-string — a missing key, an upstream shape change
   * — renders the em-dash placeholder rather than `undefined`, and is never
   * coerced through a number.
   */
  private revenue(data: DashboardOverviewMetrics | null): string {
    const value = data?.revenue;
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** An integer counter, rendered as its own digits. */
  private counter(
    data: DashboardOverviewMetrics | null,
    metric: DashboardWidgetCounter,
  ): string {
    const value = data?.[metric];
    return typeof value === 'number' && Number.isFinite(value)
      ? String(value)
      : this.emptyValue();
  }

  /** A count of zero is calm; anything above it wants attention. */
  private tone(count: number | undefined): MetricCard['tone'] {
    return (count ?? 0) > 0 ? 'warning' : 'neutral';
  }

  private card(
    id: keyof DashboardOverviewMetrics,
    tone: MetricCard['tone'],
    value: string,
    valueDir: MetricCard['valueDir'] = 'auto',
  ): MetricCard {
    return {
      id,
      labelKey: `page.dashboard.widgets.metrics.${id}`,
      value,
      icon: METRIC_ICONS[id],
      tone,
      periodScoped: id === 'revenue' || id === 'orders',
      valueDir,
    };
  }

  /** `generated_at` is an ISO-8601 UTC timestamp; render it in the local zone. */
  protected generatedAt(): string {
    const value = this.overview().widget?.generated_at;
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
      this.overview.set(INITIAL_STATE);
    }

    this.api
      .widget('overview', this.period(), options)
      .pipe(
        tap((widget) => {
          this.overview.set({
            status: widget?.available === true ? 'ready' : 'unavailable',
            widget: widget ?? null,
            errorMessage: 'errors.generic',
          });
        }),
        catchError((error: ApiError) => {
          // 404 = the key is gone from `DashboardService::KEYS`. Hide the tile;
          // never sign the operator out. 403 is toasted centrally and is a
          // permission error, not a session error.
          this.overview.set({
            status: error?.statusCode === 404 ? 'hidden' : 'error',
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
