import { positiveIntegerQueryValue } from './list-query';

/**
 * A resource id read from a route or query parameter.
 *
 * Returns `null` — never `undefined`, never `NaN` — for anything that is not a
 * positive integer, so a caller can branch on `=== null` and render not-found
 * without a second guard. `/tenants/abc` and `/tenants/0` are both "no id".
 *
 * Shares its predicate with {@link positiveIntegerQueryValue} so a value that
 * survives a URL filter and a value that survives a route param can never
 * disagree.
 */
export function numericRouteId(value: string | null): number | null {
  return positiveIntegerQueryValue(value) ?? null;
}
