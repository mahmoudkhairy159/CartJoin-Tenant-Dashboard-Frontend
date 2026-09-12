import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { GeoDropdownQuery } from './geo-api.service';
import { StatesApiService } from './states-api.service';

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
 * The feed itself is the **index**, projected onto options: there is no
 * `list-dropdown` on this guard, so `GeoApiService.dropdown()` reads
 * `/area/<level>` with `search`, `per_page` and the snake_case parent id.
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
   * Drops every cached feed.
   *
   * Called when the interface language changes: `name` is resolved from
   * `Accept-Language`, so an Arabic screen must not be served the English
   * names cached a moment earlier.
   *
   * There is no per-level invalidation and no child-count helper here, unlike
   * the platform admin surface this was ported from: geography is read-only on
   * this guard, so nothing a tenant admin does can invalidate a feed or
   * cascade-delete a parent.
   */
  invalidateAll(): void {
    this.cache.clear();
  }

  private feed(
    level: 'country' | 'state' | 'city',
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
