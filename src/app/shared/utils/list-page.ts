import { DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { QueryParamValue } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { Observable, Subscription } from 'rxjs';
import {
  FilterSpec,
  ListFilterValues,
  ListQuery,
  ListQuerySort,
  NoListFilters,
  emptyPaginated,
  filterKeys,
  outOfRangePageParam,
  readFilterValues,
  readListQuery,
  stringQueryValue,
  toFilterValue,
} from './list-query';

/** Lifecycle of one server-side list page load. */
export type ListStatus = 'loading' | 'ready' | 'error';

export interface ListPageControllerConfig<T, TFilters extends object = NoListFilters> {
  /** Performs the paginated request for a query read from the URL. */
  fetch: (query: ListQuery<TFilters>) => Observable<Paginated<T> | null | undefined>;
  /**
   * This resource's filters. Declaring them here is what lets the controller
   * read them from the URL, expose them to the filter bar, and clear them —
   * instead of each list page repeating its own key list five times.
   */
  filters?: FilterSpec<TFilters>;
  /** Immutable parent relationship filters; override URL values on every request. */
  fixedFilters?: Readonly<Record<string, number>>;
}

/** Allows a list to initialize after component inputs are bound. */
export interface ListPageControllerDependencies {
  route: ActivatedRoute;
  router: Router;
  destroyRef: DestroyRef;
}

/**
 * The URL-driven list pipeline every feature list page shares: read the
 * `ListQuery` from the route query params, fetch through the feature API
 * service, expose loading/ready/error + page signals, reflect pager and sort
 * changes back into the URL, and recover from an out-of-range `?page=` by
 * navigating to `last_page`.
 *
 * Construct it from a component field initializer (an injection context), like
 * `createAsyncFormSubmit`:
 *
 * ```ts
 * private readonly list = new ListPageController<Role>({
 *   fetch: (query) => this.rolesApi.list(toRoleListQuery(query)),
 * });
 * ```
 *
 * Feature-specific concerns stay in the component: columns, filter
 * definitions, confirm dialogs, exports/imports. Filter *keys* come from the
 * config's {@link ListPageControllerConfig.filters} spec, so `applyFilters`
 * and `clearFilters` are shared rather than rewritten per feature.
 */
export class ListPageController<T, TFilters extends object = NoListFilters> {
  private readonly route: ActivatedRoute;
  private readonly router: Router;
  private readonly destroyRef: DestroyRef;
  private readonly config: ListPageControllerConfig<T, TFilters>;

  readonly query = signal<ListQuery<TFilters>>({} as ListQuery<TFilters>);
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<T> | null>(null);
  readonly errorMessage = signal('errors.generic');
  readonly sortState = computed<ListQuerySort | null>(() => this.query().sort ?? null);

  /** The current `search` + declared filters, shaped for the filter bar's `[query]`. */
  readonly filterQuery = computed<ListFilterValues>(() => {
    const query = this.query() as Record<string, unknown>;
    const values: ListFilterValues = { search: toFilterValue(query['search']) };

    this.filterKeys.forEach((key) => {
      values[key] = toFilterValue(query[key]);
    });

    return values;
  });

  /** Whether any filter (including `search`) is narrowing the list. */
  readonly isFiltered = computed<boolean>(() => {
    const query = this.query() as Record<string, unknown>;
    return (
      Boolean(query['search']) ||
      this.filterKeys.some(
        (key) => !(key in (this.config.fixedFilters ?? {})) && query[key] !== undefined,
      )
    );
  });

  private recoveringPage = false;
  private requestSubscription?: Subscription;

  constructor(
    config: ListPageControllerConfig<T, TFilters>,
    dependencies?: ListPageControllerDependencies,
  ) {
    this.config = config;
    this.route = dependencies?.route ?? inject(ActivatedRoute);
    this.router = dependencies?.router ?? inject(Router);
    this.destroyRef = dependencies?.destroyRef ?? inject(DestroyRef);

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const query = { ...readListQuery(params, this.config.filters), ...this.config.fixedFilters };
      this.query.set(query);
      this.load(query);
    });
  }

  private get filterKeys(): readonly string[] {
    return filterKeys(this.config.filters);
  }

  /**
   * Reflects a filter-bar emission into the URL. Every declared filter is
   * written — an absent one clears its param — and paging restarts at page 1.
   */
  applyFilters(raw: Readonly<Record<string, unknown>>): void {
    const params: Record<string, QueryParamValue | null> = {
      search: stringQueryValue(raw['search']) ?? null,
      page: 1,
    };

    const spec = this.config.filters;
    if (spec) {
      const values = readFilterValues(raw, spec) as Record<string, QueryParamValue | undefined>;
      this.filterKeys.forEach((key) => {
        params[key] = values[key] ?? null;
      });
    }

    this.updateQueryParams(params);
  }

  /** Clears `search`, every declared filter, and the page param. */
  clearFilters(): void {
    const params: Record<string, QueryParamValue | null> = { search: null, page: null };

    this.filterKeys.forEach((key) => {
      params[key] = null;
    });

    this.updateQueryParams(params);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.updateQueryParams({ page: event.page, per_page: event.per_page });
  }

  /**
   * Reflects the table's sort into the URL query (`sortBy`/`sortDirection`,
   * cleared on the third header click). Sorting restarts at page 1; the params
   * ride the list request forward-compatibly.
   */
  applySort(sort: ListQuerySort | null): void {
    this.updateQueryParams({
      sortBy: sort?.field ?? null,
      sortDirection: sort?.direction ?? null,
      page: 1,
    });
  }

  retry(): void {
    this.load(this.query());
  }

  /** Re-fetches with the current query after a mutation (delete, status flip…). */
  reload(): void {
    this.load(this.query());
  }

  /**
   * Merges a param patch into the current URL. `null` values clear the param;
   * the navigation replaces history so a filtered view stays shareable
   * without polluting the back stack.
   */
  updateQueryParams(params: Record<string, QueryParamValue | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private load(query: ListQuery): void {
    // URL changes, retries, and mutation reloads can overlap on a slow API.
    // Cancel the superseded request so a late response cannot replace the
    // newest table state (or escape as an aborted-request global error).
    this.requestSubscription?.unsubscribe();
    this.status.set('loading');
    this.requestSubscription = this.config
      .fetch(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const nextPage = page ?? emptyPaginated<T>(query);
          if (this.recoverOutOfRangePage(nextPage)) {
            return;
          }
          this.recoveringPage = false;
          this.page.set(nextPage);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  private recoverOutOfRangePage(page: Paginated<T>): boolean {
    const targetPage = outOfRangePageParam(page, this.query().page);
    if (this.recoveringPage || targetPage === undefined) {
      return false;
    }

    this.recoveringPage = true;
    this.updateQueryParams({ page: targetPage });
    return true;
  }
}
