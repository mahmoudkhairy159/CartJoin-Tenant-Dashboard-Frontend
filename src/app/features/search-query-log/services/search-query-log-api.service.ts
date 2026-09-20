import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import { SearchQueryLogListQuery } from '../models/search-query-log-filters.model';

/**
 * The search query log — one route, `GET /search/query-log`.
 *
 * The controller assembles its filter array by hand, so only `search`,
 * `zeroResultsOnly` and `dateRange` survive; everything else in the query
 * string is dropped before the repository sees it. `zeroResultsOnly` is read
 * with `$request->boolean(...)`, so it is sent only when narrowing — a `0`
 * would be indistinguishable from omitting it.
 *
 * **`tenantId` is never sent**, and not only because of the surface rule: the
 * controller answers 404 when a supplied one differs from the JWT's.
 */
@Injectable({ providedIn: 'root' })
export class SearchQueryLogApiService {
  private readonly api = inject(ApiClient);

  listRecords(
    query: SearchQueryLogListQuery = {},
  ): Observable<Paginated<SearchQueryLog> | undefined> {
    return this.api.get<Paginated<SearchQueryLog>>('search/query-log', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        // Truthy-only: `0` narrows nothing, so it is left out entirely.
        zeroResultsOnly: query.zeroResultsOnly === 1 ? 1 : undefined,
        // The controller keeps `dateRange` only when
        // `is_array($request->input('dateRange'))`, and
        // `SearchQueryLogFilter::dateRange()` then requires exactly two
        // elements — so it goes out as `dateRange[0]`/`dateRange[1]`, never as
        // a comma-joined scalar.
        ...rangeQueryParams('dateRange', query.dateRange),
      }),
    });
  }
}
