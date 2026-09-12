/**
 * The search query log — `Modules/Search`, one route:
 * `GET /search/query-log`, gated on `search-query-log.show`.
 *
 * What shoppers typed into the storefront search, how many results came back,
 * and which facets were applied. Read-only: nothing on this guard writes or
 * deletes a row, and there is no export.
 *
 * ⚠️ **Naming another tenant is a 404, not a filtered list.** The controller
 * compares a supplied `tenantId` against the JWT's and answers "not found"
 * when they differ — deliberate anti-enumeration. This client never sends one,
 * so it never sees that branch; it is recorded because a 404 here would
 * otherwise look like a missing feature.
 */

export interface SearchQueryLog {
  id: number;
  /** What was typed. */
  query: string | null;
  /** Zero is the interesting case: a search that found nothing. */
  result_count: number | null;
  /** `filters_json` on the model — the facets applied alongside the term. */
  filters: Record<string, unknown> | null;
  created_at: string | null;
}

/** A search that returned nothing is a gap in the catalogue, not a typo. */
export function isZeroResultQuery(log: SearchQueryLog): boolean {
  return log.result_count === 0;
}
