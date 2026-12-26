import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  EntitySelectSource,
  withEntityDetails,
} from '@shared/components/entity-select/entity-select-options.service';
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

@Injectable({ providedIn: 'root' })
export class GeoLookupService {
  private readonly countriesApi = inject(CountriesApiService);
  private readonly statesApi = inject(StatesApiService);
  private readonly citiesApi = inject(CitiesApiService);
  private readonly cache = inject(ReferenceDataCache);

  readonly countrySource = withEntityDetails(
    (query) => this.countries(query),
    (id, context) => this.countriesApi.show(id, { context }),
  );

  stateSource(country: () => number | null): EntitySelectSource {
    return withEntityDetails(
      (query) => {
        const countryId = country();
        return countryId == null ? of(undefined) : this.states({ ...query, countryId });
      },
      (id, context) => this.statesApi.show(id, { context }),
    );
  }

  citySource(
    parent: () => { countryId: number; stateId?: number } | { stateId: number } | null,
  ): EntitySelectSource {
    return withEntityDetails(
      (query) => {
        const scope = parent();
        return scope ? this.cities({ ...query, ...scope }) : of(undefined);
      },
      (id, context) => this.citiesApi.show(id, { context }),
    );
  }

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
    this.cache.invalidate('geography');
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

    return this.cache.read('geography', { ...query, level }, () => api.dropdown(query));
  }
}
