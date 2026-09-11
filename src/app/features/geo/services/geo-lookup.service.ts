import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { GEO_LEVELS, GeoLevel } from '@domain/models/geo.model';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { GeoDropdownQuery } from './geo-api.service';
import { StatesApiService } from './states-api.service';

/** Dependent-record counts shown in a cascade-delete confirmation. */
export interface GeoChildCounts {
  states: number;
  cities: number;
}

/**
 * The one method {@link GeoLookupService.feed} needs from a level's API
 * service. Structural rather than the concrete class so the cache does not have
 * to name three generic parameters it never uses.
 */
interface GeoDropdownSource {
  dropdown(query: GeoDropdownQuery): Observable<Paginated<DropdownOption> | undefined>;
}

/**
 * The one place geography option feeds are cached.
 *
 * Reference data is cached per session; entity lists never are. A dropdown feed
 * is reference data, so each one is held behind a `shareReplay(1)` keyed by
 * **level + parent id + locale**:
 *
 * - *parent id*, because `states?countryId=12` and `states?countryId=13` are
 *   different answers to the same question;
 * - *locale*, because `name` is resolved from `Accept-Language`, so a language
 *   switch must not serve English names into an Arabic screen.
 *
 * Searched feeds are **not** cached. A search is a narrowing of a list, not
 * reference data, and caching one would pin a keystroke's worth of results.
 *
 * {@link invalidate} clears a level *and every level beneath it*, mirroring
 * what the platform does to its own cache keys — and, more importantly,
 * covering the cascade delete: removing a country removes its states and
 * cities, so a stale child feed would offer options that no longer exist.
 */
@Injectable({ providedIn: 'root' })
export class GeoLookupService {
  private readonly countriesApi = inject(CountriesApiService);
  private readonly statesApi = inject(StatesApiService);
  private readonly citiesApi = inject(CitiesApiService);
  private readonly i18n = inject(I18nService);

  private readonly cache = new Map<string, Observable<Paginated<DropdownOption> | undefined>>();

  /** Country options, optionally narrowed by a server-side search. */
  countries(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('country', this.countriesApi, query);
  }

  /**
   * State options for one country. Passing no `countryId` returns every state,
   * which is what the states *list* filter wants; the cascading form control
   * always supplies one.
   */
  states(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('state', this.statesApi, query);
  }

  /** City options, narrowed by `stateId` (preferred) or `countryId`. */
  cities(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('city', this.citiesApi, query);
  }

  /**
   * Drops the cached feeds for `level` and everything under it.
   *
   * Called after every geo mutation. A country edit invalidates states and
   * cities too — not out of caution, but because a country delete really does
   * remove them.
   */
  invalidate(level: GeoLevel): void {
    const from = GEO_LEVELS.indexOf(level);
    const affected = new Set<string>(GEO_LEVELS.slice(from));

    for (const key of [...this.cache.keys()]) {
      const [keyLevel] = key.split(':');
      if (keyLevel !== undefined && affected.has(keyLevel)) {
        this.cache.delete(key);
      }
    }
  }

  /** Drops every cached feed — used when the interface language changes. */
  invalidateAll(): void {
    this.cache.clear();
  }

  /**
   * How many states and cities a country owns, or how many cities a state
   * owns, for the cascade-delete confirmation.
   *
   * Best-effort by design: there is no impact-preview endpoint, so these are
   * two ordinary list reads with `per_page=1` whose `pagination.total` is the
   * only thing read. A failure resolves to `null` rather than rejecting, so a
   * transient error degrades the dialog to a cascade warning without numbers
   * instead of blocking a legitimate deletion.
   */
  childCounts(level: 'country' | 'state', id: number): Observable<GeoChildCounts | null> {
    const cities = this.citiesApi
      .listRecords(
        level === 'country' ? { countryId: id, per_page: 1 } : { stateId: id, per_page: 1 },
      )
      .pipe(map(totalOf));

    if (level === 'state') {
      return cities.pipe(
        map((cityCount): GeoChildCounts => ({ states: 0, cities: cityCount })),
        catchError(() => of(null)),
      );
    }

    const states = this.statesApi.listRecords({ countryId: id, per_page: 1 }).pipe(map(totalOf));

    return forkJoin({ states, cities }).pipe(catchError(() => of(null)));
  }

  private feed(
    level: GeoLevel,
    api: GeoDropdownSource,
    query: GeoDropdownQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    // A searched feed is a narrowing of a list, not reference data.
    if (query.search) {
      return api.dropdown(query);
    }

    // `per_page` belongs in the key: a caller asking for a wider page than the
    // one already cached must not be handed the narrower answer. Resolving a
    // stored id to its label does exactly that, and silently receiving the
    // cached 100 rows is why a country outside them rendered as a bare id.
    const key = [
      level,
      query.stateId ?? query.countryId ?? 'all',
      query.per_page ?? 'default',
      this.i18n.language(),
    ].join(':');
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const feed = api.dropdown(query).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    this.cache.set(key, feed);
    return feed;
  }
}

function totalOf(page: Paginated<unknown> | undefined): number {
  return page?.pagination.total ?? 0;
}
