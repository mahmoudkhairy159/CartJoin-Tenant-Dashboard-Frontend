import { Injectable } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue } from '@core/api/query-params.util';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { City, CityListItem } from '@domain/models/geo.model';
import { CityListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';

/**
 * `/area/cities` — index, show and the two by-parent lookups, all read-only.
 *
 * Filters: `search` (translated name only — unlike countries and states the
 * city filter matches no code, because cities have none) plus the two parent
 * ids, which the tenant controller reads as **`country_id`** and **`state_id`**.
 * A camelCase key is silently dropped. `isActive` is pinned server-side. Both index and show eager-load `country` and `state`,
 * so both parent names ride along on every row.
 */
@Injectable({ providedIn: 'root' })
export class CitiesApiService extends GeoApiService<City, CityListItem, CityListQuery> {
  constructor(api: ApiClient) {
    super(api, 'area/cities');
  }

  protected override filterParams(query: CityListQuery): Record<string, QueryParamValue> {
    return { country_id: query.countryId, state_id: query.stateId };
  }

  protected override toOption(row: CityListItem): DropdownOption {
    return { id: row.id, name: row.name };
  }
}
