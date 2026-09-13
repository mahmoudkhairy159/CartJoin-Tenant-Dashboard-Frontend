import { ParamMap } from '@angular/router';

import { QueryParamValue } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';

/** Server-side sort state carried in the URL query as `sortBy` + `sortDirection`. */
export interface ListQuerySort {
  field: string;
  direction: 'asc' | 'desc';
}

/** The paging/search/sort contract every `tenant-api` index endpoint shares. */
export interface BaseListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: ListQuerySort;
}

/** A resource with no filters beyond the base ones. */
export type NoListFilters = Record<never, never>;

/**
 * One resource's list query: the shared base plus that resource's own filters.
 *
 * Feature filters are a **type parameter**, never members of the shared type —
 * with 58 features to build, a single flat `ListQuery` would grow into the
 * union of every filter in the application and be parsed on every list page.
 */
export type ListQuery<TFilters extends object = NoListFilters> = BaseListQuery & Partial<TFilters>;

/**
 * Reads one filter from an untyped source, returning `undefined` when the value
 * is absent or invalid. The source is `unknown` because the same parser serves
 * both URL params (`string | null`) and filter-bar emissions (native values).
 */
export type QueryValueParser<TValue> = (raw: unknown) => TValue | undefined;

/**
 * A resource's filter declaration: one parser per filter key. It is the single
 * source of truth for which params a list page reads from the URL, sends to the
 * API, shows in the filter bar, and clears — see {@link ListPageController}.
 */
export type FilterSpec<TFilters extends object> = {
  readonly [K in keyof TFilters]-?: QueryValueParser<NonNullable<TFilters[K]>>;
};

/**
 * Filter values in the shape the filter bar carries them. Structurally equal to
 * `FilterBarQuery`, declared here so `shared/utils` stays free of a dependency
 * on `shared/components`.
 */
export type ListFilterValues = Record<string, string | number | undefined>;

/** Narrows an unknown query value to something the filter bar can render. */
export function toFilterValue(value: unknown): string | number | undefined {
  if (Array.isArray(value) && value.length === 2) {
    return value.map(String).join(',');
  }
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

export function readListQuery<TFilters extends object = NoListFilters>(
  paramMap: ParamMap,
  filters?: FilterSpec<TFilters>,
): ListQuery<TFilters> {
  const query: Record<string, unknown> = {};

  assign(query, 'page', positiveIntegerQueryValue(paramMap.get('page')));
  assign(query, 'per_page', positiveIntegerQueryValue(paramMap.get('per_page')));
  assign(query, 'search', stringQueryValue(paramMap.get('search')));

  const sort = readSort(paramMap);
  if (sort) {
    query['sort'] = sort;
  }

  forEachFilter(filters, (key, parse) => {
    const values = paramMap.getAll(key);
    assign(query, key, parse(values.length > 1 ? values : paramMap.get(key)));
  });

  return query as ListQuery<TFilters>;
}

/** Parses a filter-bar emission (or any untyped record) through the spec. */
export function readFilterValues<TFilters extends object>(
  source: Readonly<Record<string, unknown>>,
  filters: FilterSpec<TFilters>,
): Partial<TFilters> {
  const values: Record<string, unknown> = {};

  forEachFilter(filters, (key, parse) => {
    assign(values, key, parse(source[key]));
  });

  return values as Partial<TFilters>;
}

/** The spec's keys, for building the "clear every filter" param patch. */
export function filterKeys<TFilters extends object>(
  filters: FilterSpec<TFilters> | undefined,
): readonly string[] {
  return filters ? Object.keys(filters) : [];
}

export function toListQueryParams(
  query: Readonly<Record<string, unknown>>,
): Record<string, QueryParamValue> {
  const params: Record<string, QueryParamValue> = {};

  Object.entries(query).forEach(([key, value]) => {
    if (key === 'sort' || value === undefined || value === null || value === '') {
      return;
    }

    params[key] = value as QueryParamValue;
  });

  const { sort } = query as BaseListQuery;
  if (sort) {
    params['sortBy'] = sort.field;
    params['sortDirection'] = sort.direction;
  }

  return params;
}

/**
 * The `sortBy`/`sortDirection` pair for a list whose endpoint goes through
 * `BaseController::handleIndex`, sent **only when the field is one the
 * controller accepts**. The backend does not reject an unknown `sortBy` — it
 * silently falls back to `created_at DESC` — so forwarding it would leave the
 * URL and the table header claiming a sort the server never applied.
 */
export function sortQueryParams(
  sort: ListQuerySort | undefined,
  sortable: readonly string[],
): Record<string, QueryParamValue> {
  if (!sort || !sortable.includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function emptyPaginated<T>(query: Pick<BaseListQuery, 'page' | 'per_page'>): Paginated<T> {
  return {
    items: [],
    pagination: {
      total: 0,
      per_page: query.per_page ?? 10,
      current_page: query.page ?? 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}

/**
 * Restores the page size on the endpoints whose pagination block omits
 * `per_page` — loyalty risk alerts and the wallet reconciliation queue return
 * `{current_page, last_page, total}` only. `ApiClient` falls back to the row
 * count, which is short on the last page and would make the pager's page-size
 * selector jump; the size the caller actually requested is the honest value.
 */
export function withRequestedPageSize<T>(
  page: Paginated<T> | undefined,
  perPage: number,
): Paginated<T> | undefined {
  return page ? { ...page, pagination: { ...page.pagination, per_page: perPage } } : page;
}

/**
 * Presents an in-memory collection as the `Paginated<T>` an `entity-select`
 * source expects, applying `search` locally.
 *
 * For the handful of pickers whose backing endpoint accepts neither a search
 * term nor the scoping filter the screen needs — vendor roles being the case
 * this exists for (vendor-admins.md Constraint 9) — so the filtering the user
 * sees is honest about happening on the client.
 */
export function localPaginated<T extends { name: string }>(
  items: readonly T[],
  query: { search?: string; per_page: number },
): Paginated<T> {
  const search = query.search?.trim().toLocaleLowerCase();
  const matches = search
    ? items.filter((item) => item.name.toLocaleLowerCase().includes(search))
    : items;
  const visible = matches.slice(0, query.per_page);

  return {
    items: [...visible],
    pagination: {
      total: matches.length,
      per_page: query.per_page,
      current_page: 1,
      last_page: Math.max(1, Math.ceil(matches.length / query.per_page)),
      from: visible.length > 0 ? 1 : null,
      to: visible.length > 0 ? visible.length : null,
    },
  };
}

/**
 * When the API reports a page past `last_page`, the next URL `page` value.
 * `undefined` means no recovery; `null` clears the param on an empty list.
 */
export function outOfRangePageParam(
  page: Paginated<unknown>,
  requestedPage: number | undefined,
): number | null | undefined {
  if (page.pagination.current_page <= page.pagination.last_page || !requestedPage) {
    return undefined;
  }

  return page.pagination.total === 0 ? null : Math.max(page.pagination.last_page, 1);
}

export function stringQueryValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function positiveIntegerQueryValue(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }

  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function zeroOrOneQueryValue(value: unknown): 0 | 1 | undefined {
  return value === 0 || value === '0' ? 0 : value === 1 || value === '1' ? 1 : undefined;
}

/** Builds a `QueryValueParser` that only accepts one of a fixed set of string values (an enum). */
export function enumQueryValue<T extends string>(values: readonly T[]): QueryValueParser<T> {
  return (raw: unknown) => ((values as readonly unknown[]).includes(raw) ? (raw as T) : undefined);
}

/**
 * The int-backed counterpart of `enumQueryValue` (C3: 110 of the 131 generated
 * enums are int-backed). A URL always hands the value back as a **string**, so
 * the raw input is coerced once before the membership test — without that,
 * `?status=3` would never match `RefundStatus.SUCCEEDED === 3` and the filter
 * would silently drop off the reloaded query.
 */
export function intEnumQueryValue<T extends number>(values: readonly T[]): QueryValueParser<T> {
  return (raw: unknown) => {
    // Only a number or its string form is a candidate. Coercing anything else
    // is how `true` or `[]` would silently become the enum member `1` or `0`.
    if (typeof raw !== 'number' && typeof raw !== 'string') {
      return undefined;
    }
    if (raw === '') {
      return undefined;
    }
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    return (values as readonly unknown[]).includes(parsed) ? (parsed as T) : undefined;
  };
}

/** Accepts `"from,to"` (URL scalar) or a real two-element array. */
export function twoElementRangeQueryValue(raw: unknown): readonly [string, string] | undefined {
  const parts = Array.isArray(raw)
    ? raw.map(String)
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  if (parts.length !== 2) {
    return undefined;
  }
  const from = parts[0]?.trim() ?? '';
  const to = parts[1]?.trim() ?? '';
  return from && to ? [from, to] : undefined;
}

/** Laravel expects a real two-element query array, not a comma-delimited scalar. */
export function rangeQueryParams(
  key: string,
  range: readonly [string, string] | undefined,
): Record<string, QueryParamValue> {
  return range ? { [`${key}[0]`]: range[0], [`${key}[1]`]: range[1] } : {};
}

function readSort(paramMap: ParamMap): ListQuerySort | undefined {
  const field = stringQueryValue(paramMap.get('sortBy'));
  const direction = paramMap.get('sortDirection');
  if (!field || (direction !== 'asc' && direction !== 'desc')) {
    return undefined;
  }

  return { field, direction };
}

function forEachFilter<TFilters extends object>(
  filters: FilterSpec<TFilters> | undefined,
  visit: (key: string, parse: QueryValueParser<unknown>) => void,
): void {
  if (!filters) {
    return;
  }

  Object.entries(filters).forEach(([key, parse]) => {
    visit(key, parse as QueryValueParser<unknown>);
  });
}

/** Assigns only defined values, so an absent filter stays absent (not `undefined`). */
function assign(target: Record<string, unknown>, key: string, value: unknown): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
