import { Injectable } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue } from '@core/api/query-params.util';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { State, StateListItem } from '@domain/models/geo.model';
import { StateListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';

/**
 * `/area/states` — index, show and the by-country lookup, all read-only.
 *
 * ⚠️ The parent filter on the index is **`country_id`**, not `countryId`:
 * `Tenant\StateController::listFilters` reads the snake_case key, and a
 * camelCase one is silently dropped — leaving the list unfiltered. `isActive`
 * is pinned server-side and is never sent.
 * Both index and show eager-load `country`, so `country_name` rides along on
 * every row and the owning-country column costs no extra request.
 */
@Injectable({ providedIn: 'root' })
export class StatesApiService extends GeoApiService<State, StateListItem, StateListQuery> {
  constructor(api: ApiClient) {
    super(api, 'area/states');
  }

  protected override filterParams(query: StateListQuery): Record<string, QueryParamValue> {
    return { country_id: query.countryId };
  }

  protected override toOption(row: StateListItem): DropdownOption {
    return { id: row.id, name: row.name };
  }
}
