import type { Pagination } from '@core/models/paginated.model';
import { RecommendationExclusionScope } from '@domain/enums/recommendation-exclusion-scope';
import { RecommendationPlacement } from '@domain/enums/recommendation-placement';
import { RecommendationRail } from '@domain/enums/recommendation-rail';

/**
 * Recommendation curation — `Modules/RecommendationEngine`.
 *
 * The store does not build recommendations; the engine does. What it can do is
 * **exclude** a product from a rail, **pin** one product as a recommendation
 * for another, and read how the rails performed.
 *
 * Three shapes of asymmetry run through the module:
 *
 * - **Exclusions can be listed. Pins cannot.** There is a `GET` for
 *   `recommendations/exclusions` and none for `recommendations/pins`, so a pin
 *   can be created and removed but never read back. Recorded in
 *   `tenant-dashboard-frontend-documentation/backend-patches/`.
 * - **Both deletes take a body**, not a path id — `DELETE
 *   recommendations/exclusions` with `{product_id, scope}`. The composite key
 *   *is* the body, so there is no id to put in a URL.
 * - **The exclusion list is not paginated.** It answers
 *   `{ exclusions: [...] }` — a bare array under a named key, not the
 *   `data`/`pagination` envelope the rest of the surface uses.
 */

export interface RecommendationExclusion {
  id: number;
  product_id: number;
  product_name?: string | null;
  scope: RecommendationExclusionScope | null;
  /** Resolved in the request's locale by the backend enum. */
  scope_label: string | null;
}

/** What `GET recommendations/exclusions` answers: a named array, unpaginated. */
export interface RecommendationExclusionList {
  exclusions?: readonly RecommendationExclusion[];
  pagination?: Pagination;
}

/**
 * `POST recommendations/exclusions` — `product_id` is validated
 * `exists:products,id`, **not** tenant-scoped, so the store is trusted to name
 * its own product. The dashboard feeds the picker from this store's dropdown
 * so the question does not arise.
 */
export interface RecommendationExclusionPayload {
  product_id: number;
  scope: RecommendationExclusionScope;
}

/**
 * `POST recommendations/pins`.
 *
 * `related_product_id` is validated `different:product_id`, so a product
 * cannot be pinned to itself. `placement` is nullable and means "every
 * placement" when omitted.
 */
export interface RecommendationPinPayload {
  product_id: number;
  related_product_id: number;
  placement?: RecommendationPlacement | null;
  sort_order?: number | null;
}

/** `DELETE recommendations/pins` — the same composite key, minus the ordering. */
export interface RecommendationPinKey {
  product_id: number;
  related_product_id: number;
  placement?: RecommendationPlacement | null;
}

/** What a create answers with: the row's id and its key, nothing more. */
export interface RecommendationExclusionCreated {
  id: number;
  product_id: number;
  scope: RecommendationExclusionScope | null;
  tenant_id: number;
}

export interface RecommendationPinCreated {
  id: number;
  product_id: number;
  related_product_id: number;
  tenant_id: number;
}

// ---------------------------------------------------------------------------
// Performance
// ---------------------------------------------------------------------------

/** One day's totals for one rail, straight from `recommendation_metrics`. */
export interface RecommendationMetricRow {
  rail: RecommendationRail | null;
  /** A date, not a timestamp — `day` is a `DATE` column. */
  day: string;
  impressions: number;
  clicks: number;
}

/**
 * `GET recommendations/performance`.
 *
 * `days` echoes what was asked for and defaults to 30. `rail` echoes the
 * filter — **as the enum object PHP serialises**, not as a scalar, so it is
 * not relied on here; the request already knows what it asked for.
 */
export interface RecommendationPerformance {
  days: number;
  rows: readonly RecommendationMetricRow[];
}

/** Click-through as a percentage string, or `null` when nothing was shown. */
export function clickThroughRate(row: RecommendationMetricRow): string | null {
  if (row.impressions <= 0) {
    return null;
  }
  return ((row.clicks / row.impressions) * 100).toFixed(1);
}

/** Totals across the returned rows, for the summary line. */
export function totalMetrics(rows: readonly RecommendationMetricRow[]): {
  impressions: number;
  clicks: number;
} {
  return rows.reduce(
    (totals, row) => ({
      impressions: totals.impressions + row.impressions,
      clicks: totals.clicks + row.clicks,
    }),
    { impressions: 0, clicks: 0 },
  );
}
