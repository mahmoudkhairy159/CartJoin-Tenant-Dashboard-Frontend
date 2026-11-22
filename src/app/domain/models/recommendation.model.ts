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
 * Both delete endpoints identify records by a composite key in the body.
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
 * `POST recommendations/exclusions` uses a product selected in this store.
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

export interface RecommendationPin extends RecommendationPinKey {
  id: number;
  product_name: string | null;
  related_product_name: string | null;
  placement: RecommendationPlacement | null;
  sort_order: number;
}

export interface RecommendationPinList {
  pins: RecommendationPin[];
  pagination: Pagination;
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
