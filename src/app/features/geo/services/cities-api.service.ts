import { Injectable } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue } from '@core/api/query-params.util';
import { City, CityListItem, CityPayload } from '@domain/models/geo.model';
import { CityListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';

/**
 * `/area/cities` — verified against `Modules/Area/routes/tenant-api.php:34-39` (index, show, by-country, by-state — read-only).
 *
 * Filters: `search` (translated name only — unlike countries and states the
 * city filter matches no code, because cities have none), `isActive`,
 * `countryId`, `stateId`. Both index and show eager-load `country` and `state`,
 * so both parent names ride along on every row.
 */
@Injectable({ providedIn: 'root' })
export class CitiesApiService extends GeoApiService<City, CityListItem, CityListQuery, CityPayload> {
  constructor(api: ApiClient) {
    super(api, 'area/cities');
  }

  protected override filterParams(query: CityListQuery): Record<string, QueryParamValue> {
    return {
      isActive: query.isActive,
      countryId: query.countryId,
      stateId: query.stateId,
    };
  }
}
