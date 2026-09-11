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
 * **The tenant surface has no composite widgets.** Where the platform admin
 * gets its own repository query per key (trends, status breakdowns, top lists,
 * recent orders), every tenant key is an `array_intersect_key` slice of the one
 * `DashboardRepository::tenantMetrics()` result — see `DashboardService::slice()`.
 * `overview` returns that result whole, so the five narrow keys are strict
 * **subsets of `overview`** and fetching them alongside it would be five extra
 * round trips for numbers already in hand. `DashboardComponent` therefore
 * requests `overview` alone; the narrow keys are modelled here because they are
 * part of the published contract, not because the screen calls them.
 *
 * A period-over-period trend would need `GET /reports/revenue`, which is a
 * separate module with its own permission. It arrives with the Reports feature.
 */

/** `DashboardService::KEYS['tenant-api']`, in declaration order. */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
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
