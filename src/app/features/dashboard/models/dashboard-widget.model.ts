/**
 * `GET /dashboard/widgets/{key}?period=…` — the whole Dashboard module surface
 * on this guard.
 *
 * Verified against `Modules/Dashboard/`:
 *
 * - `routes/tenant-api.php:9` — a single route, `dashboard/widgets/{key}`,
 *   gated on `dashboard.show`.
 * - `App/Services/DashboardService.php` — the tenant key set is a **PHP
 *   constant**, `KEYS['tenant-api']`. There is no key-registry endpoint, so the
 *   frontend hardcodes the same names; anything else is a 404.
 * - `DashboardService::PERIODS` is likewise a constant, and
 *   `App/Http/Requests/WidgetRequest.php` validates `in:today,7d,30d`.
 *   `period` is `sometimes`, so an omitted param is the controller's `'today'`
 *   default.
 * - `DashboardService::widget()` throws `ModelNotFoundException` for an unknown
 *   key **or** an unknown period, which the controller maps to a **404** —
 *   never a 403 and never a session error.
 *
 * **`summary` is the one composite; the rest are slices.** Every other tenant
 * key is an `array_intersect_key` slice of the one
 * `DashboardRepository::tenantMetrics()` result — see `DashboardService::slice()`.
 * `overview` returns that result whole, so the five narrow keys are strict
 * **subsets of `overview`** and fetching them alongside it would be five extra
 * round trips for numbers already in hand.
 *
 * `summary` is different: `DashboardRepository::tenantSummary()` runs six query
 * groups — those same counters plus a gap-filled revenue series, the period's
 * order-status breakdown, top products, recent orders and the low-stock items
 * behind the counter — and returns them together. `DashboardComponent` requests
 * it alone, so the screen is one request, one cache entry and one loading
 * state. The narrow keys are modelled here because they are part of the
 * published contract, not because the screen calls them.
 *
 * The series is the dashboard's own trend. `GET /reports/revenue` still owns
 * *reporting* — arbitrary date ranges, exports, its own permission — and is
 * reached from the Reports feature, not from here.
 */

/** `DashboardService::KEYS['tenant-api']`, in declaration order. */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
  'summary',
  'revenue',
  'orders',
  'low_stock',
  'products',
  'support',
] as const;

export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

/** `DashboardService::PERIODS` / `WidgetRequest` `in:today,7d,30d`. */
export const DASHBOARD_WIDGET_PERIODS = ['today', '7d', '30d'] as const;

export type DashboardWidgetPeriod = (typeof DASHBOARD_WIDGET_PERIODS)[number];

/** The controller's `$request->input('period', 'today')` fallback. */
export const DEFAULT_DASHBOARD_WIDGET_PERIOD: DashboardWidgetPeriod = 'today';

/**
 * The `overview` payload — `DashboardRepository::tenantMetrics()` returned whole.
 *
 * `revenue` is the **only** money field: a bcmath 2-decimal **string**, rendered
 * byte-for-byte and never parsed for arithmetic. Everything else is an integer
 * counter. Every member is optional because the payload is a raw array — no
 * `JsonResource` guarantees a key.
 *
 * Note which counters honour `period` and which do not, because the period
 * toggle silently implies "all of these moved":
 *
 * | Field                 | Scoped by period? | Query |
 * |-----------------------|-------------------|-------|
 * | `revenue`             | yes (`paid_at >=`) | paid payments |
 * | `orders`              | yes (`created_at >=`) | all orders |
 * | `open_orders`         | **no** — current state | status in pending/confirmed/processing |
 * | `low_stock`           | **no** — current state | balances at or below threshold |
 * | `products`            | **no** — lifetime total | all products |
 * | `open_support_tickets`| **no** — current state | status in 1,2 |
 *
 * The UI must not label the unscoped four with the selected period.
 */
export interface DashboardOverviewMetrics {
  readonly revenue?: string;
  readonly orders?: number;
  readonly open_orders?: number;
  readonly low_stock?: number;
  readonly products?: number;
  readonly open_support_tickets?: number;
}

/**
 * The five narrow keys are `array_intersect_key` slices of the same metric set
 * (`DashboardService::slice()`), so the overview shape covers all six keys.
 */
export type DashboardWidgetMetrics = DashboardOverviewMetrics;

/**
 * `summary.metrics` — `overview` plus the figures a store leads with, from
 * `DashboardRepository::tenantSummaryMetrics()`.
 *
 * `aov` is money: a bcmath string like `revenue`, divided server-side with
 * `bcdiv` so no float ever touches it. An idle store answers `'0.00'`, not a
 * division error.
 *
 * Period-scoped here: `paid_orders`, `aov`, `new_customers`,
 * `failed_payments` (plus `revenue` and `orders` inherited above). Current
 * state: `customers`, `pending_returns`, and the four inherited counters.
 */
export interface DashboardSummaryMetrics extends DashboardOverviewMetrics {
  readonly paid_orders?: number;
  readonly aov?: string;
  readonly new_customers?: number;
  readonly customers?: number;
  readonly failed_payments?: number;
  readonly pending_returns?: number;
}

/**
 * One point of `summary.revenue_series`.
 *
 * `bucket` is a **label, not a timestamp**: `YYYY-MM-DD HH` for `today` and
 * `YYYY-MM-DD` for the other two periods, cut server-side with `SUBSTR` so the
 * expression behaves the same on MySQL and SQLite. The series is **gap-filled**
 * — every bucket in the period is present, a quiet one carrying `'0.00'` and
 * `0` — so a chart never has to interpolate.
 */
export interface DashboardRevenuePoint {
  readonly bucket: string;
  /** Paid revenue in the bucket. A money string; never parsed. */
  readonly revenue: string;
  readonly orders: number;
}

/** One slice of `summary.order_status`, heaviest first. `status` is the enum's string value. */
export interface DashboardOrderStatusSlice {
  readonly status: string;
  readonly count: number;
}

/**
 * One row of `summary.top_products`, best-selling first.
 *
 * `name` and `sku` come from the **denormalised** `order_items` columns — what
 * the customer bought under, not the product's current translated name — so
 * they need no locale and survive a rename. `product_id` is nullable because a
 * line survives its product's deletion; a row without one is not a link.
 */
export interface DashboardTopProduct {
  readonly product_id: number | null;
  readonly name: string;
  readonly sku: string | null;
  readonly quantity: number;
  /** Line-total sum. A money string; never parsed. */
  readonly revenue: string;
}

/** One row of `summary.recent_orders`, newest first. Current state, not period-scoped. */
export interface DashboardRecentOrder {
  readonly id: number;
  readonly order_number: string;
  readonly status: string;
  readonly payment_status: string;
  /** A money string; never parsed. */
  readonly grand_total: string;
  readonly customer_name: string | null;
  readonly created_at: string;
}

/**
 * One row of `summary.low_stock_items`, scarcest first — the items behind the
 * `low_stock` counter.
 *
 * `available` is on-hand less reserved, the same expression the counter
 * thresholds on. `product_name` is the translation for the **server's** locale
 * and is null when that locale has no row.
 */
export interface DashboardLowStockItem {
  readonly variant_id: number;
  readonly product_id: number;
  readonly product_name: string | null;
  readonly sku: string | null;
  readonly location_code: string | null;
  readonly available: number;
  readonly threshold: number;
}

/**
 * The `summary` payload — `DashboardRepository::tenantSummary()`.
 *
 * The one **composite** key on this guard: where every other key is a slice of
 * one flat metric array, this is six query groups returned together, so the
 * screen makes one request and has one loading state instead of seven.
 *
 * Every member is optional for the same reason as `overview`: the payload is a
 * raw array with no `JsonResource` guaranteeing a key, and an older deployment
 * answers 404 for the whole widget rather than a partial shape.
 */
export interface DashboardSummary {
  readonly metrics?: DashboardSummaryMetrics;
  readonly revenue_series?: readonly DashboardRevenuePoint[];
  readonly order_status?: readonly DashboardOrderStatusSlice[];
  readonly top_products?: readonly DashboardTopProduct[];
  readonly recent_orders?: readonly DashboardRecentOrder[];
  readonly low_stock_items?: readonly DashboardLowStockItem[];
}

/** The integer counters, as a union — keeps tile wiring type-checked. */
export type DashboardWidgetCounter = Exclude<keyof DashboardOverviewMetrics, 'revenue'>;

/** Which counters `DashboardRepository::tenantMetrics()` recomputes per period. */
export const PERIOD_SCOPED_METRICS = ['revenue', 'orders'] as const;

export type PeriodScopedMetric = (typeof PERIOD_SCOPED_METRICS)[number];

export function isPeriodScoped(field: keyof DashboardOverviewMetrics): boolean {
  return (PERIOD_SCOPED_METRICS as readonly string[]).includes(field);
}

export interface DashboardWidgetDataByKey {
  overview: DashboardOverviewMetrics;
  summary: DashboardSummary;
  revenue: DashboardWidgetMetrics;
  orders: DashboardWidgetMetrics;
  low_stock: DashboardWidgetMetrics;
  products: DashboardWidgetMetrics;
  support: DashboardWidgetMetrics;
}

export type DashboardWidgetData = DashboardWidgetDataByKey[DashboardWidgetKey];

/** The envelope's `data`, built inline by `DashboardService::widget()`. */
export interface DashboardWidget<K extends DashboardWidgetKey = DashboardWidgetKey> {
  readonly key: K;
  readonly period: DashboardWidgetPeriod;
  /**
   * The service always emits `true` today, but it is part of the contract and a
   * future gated widget will emit `false`. Honour it as an in-band
   * "unavailable" tile rather than assuming data is present.
   */
  readonly available: boolean;
  readonly data: DashboardWidgetDataByKey[K];
  readonly generated_at: string;
  /** `config('dashboard.cache_ttl_seconds', 300)` — the server-side cache TTL. */
  readonly cache_ttl_seconds: number;
}

export function isDashboardWidgetKey(value: unknown): value is DashboardWidgetKey {
  return (DASHBOARD_WIDGET_KEYS as readonly unknown[]).includes(value);
}

export function isDashboardWidgetPeriod(value: unknown): value is DashboardWidgetPeriod {
  return (DASHBOARD_WIDGET_PERIODS as readonly unknown[]).includes(value);
}
