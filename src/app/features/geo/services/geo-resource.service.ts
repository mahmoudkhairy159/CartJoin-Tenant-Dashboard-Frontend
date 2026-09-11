import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import {
  City,
  CityListItem,
  CityPayload,
  Country,
  CountryListItem,
  CountryPayload,
  GeoLevel,
  State,
  StateListItem,
  StatePayload,
} from '@domain/models/geo.model';
import { GeoListQuery } from '../models/geo-filters.model';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { GeoWriteOptions } from './geo-api.service';
import { StatesApiService } from './states-api.service';

/** A row of any geo list. Level-specific keys are optional across the union. */
export type GeoListItem = CountryListItem | StateListItem | CityListItem;

/** A full geo record of any level. */
export type GeoRecord = Country | State | City;

/** A write body for any level. Create and update are identical at every level. */
export type GeoPayload = CountryPayload | StatePayload | CityPayload;

/**
 * Dispatches to the right level's API service.
 *
 * The three geo screens are written once and parameterised by the route's
 * `geoLevel`, so they need one object to talk to rather than three injected
 * services and a switch in every method. The dispatch lives here, once.
 *
 * This adds no HTTP of its own — every call lands on a `CrudApiService`
 * subclass, so Principle I's "components never call `HttpClient`" holds by
 * construction.
 */
@Injectable({ providedIn: 'root' })
export class GeoResourceService {
  private readonly countries = inject(CountriesApiService);
  private readonly states = inject(StatesApiService);
  private readonly cities = inject(CitiesApiService);

  list(level: GeoLevel, query: GeoListQuery): Observable<Paginated<GeoListItem> | undefined> {
    switch (level) {
      case 'country':
        return this.countries.listRecords(query);
      case 'state':
        return this.states.listRecords(query);
      case 'city':
        return this.cities.listRecords(query);
    }
  }

  show(level: GeoLevel, id: number): Observable<GeoRecord | undefined> {
    switch (level) {
      case 'country':
        return this.countries.show(id);
      case 'state':
        return this.states.show(id);
      case 'city':
        return this.cities.show(id);
    }
  }

  /**
   * The payload cast is the one place the union collapses back onto a level.
   * `toGeoPayload` builds exactly the body its level accepts, and the switch
   * below re-pairs the two; there is no way to express "this payload belongs to
   * this level" in the type system without three parallel call sites, which is
   * what this service exists to avoid.
   */
  create(
    level: GeoLevel,
    payload: GeoPayload,
    options?: GeoWriteOptions,
  ): Observable<GeoRecord | undefined> {
    switch (level) {
      case 'country':
        return this.countries.createRecord(payload as CountryPayload, options);
      case 'state':
        return this.states.createRecord(payload as StatePayload, options);
      case 'city':
        return this.cities.createRecord(payload as CityPayload, options);
    }
  }

  update(
    level: GeoLevel,
    id: number,
    payload: GeoPayload,
    options?: GeoWriteOptions,
  ): Observable<GeoRecord | undefined> {
    switch (level) {
      case 'country':
        return this.countries.updateRecord(id, payload as CountryPayload, options);
      case 'state':
        return this.states.updateRecord(id, payload as StatePayload, options);
      case 'city':
        return this.cities.updateRecord(id, payload as CityPayload, options);
    }
  }

  destroy(level: GeoLevel, id: number): Observable<void | undefined> {
    return this.forLevel(level).destroy(id);
  }

  toggleActive(level: GeoLevel, id: number): Observable<void | undefined> {
    return this.forLevel(level).toggleActive(id);
  }

  exportFile(level: GeoLevel, query: GeoListQuery): Observable<Blob> {
    switch (level) {
      case 'country':
        return this.countries.exportFile(query);
      case 'state':
        return this.states.exportFile(query);
      case 'city':
        return this.cities.exportFile(query);
    }
  }

  /** The mutating slice `createGeoActions` needs, already bound to a level. */
  mutationsFor(level: GeoLevel): {
    destroy(id: number): Observable<void | undefined>;
    toggleActive(id: number): Observable<void | undefined>;
  } {
    return {
      destroy: (id) => this.destroy(level, id),
      toggleActive: (id) => this.toggleActive(level, id),
    };
  }

  private forLevel(
    level: GeoLevel,
  ): CountriesApiService | StatesApiService | CitiesApiService {
    switch (level) {
      case 'country':
        return this.countries;
      case 'state':
        return this.states;
      case 'city':
        return this.cities;
    }
  }
}
