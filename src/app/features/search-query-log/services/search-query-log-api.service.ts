import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import { SearchQueryLogListQuery } from '../models/search-query-log-filters.model';

export interface SearchAnalytics {
  from: string;
  to: string;
  searches: number;
  zero_results: number;
  zero_result_rate: number | null;
  measured_searches: number;
  clicked_searches: number;
  no_click_searches: number;
  top_terms: { query: string; searches: number; zero_results: number }[];
}

@Injectable({ providedIn: 'root' })
export class SearchQueryLogApiService {
  private readonly api = inject(ApiClient);

  exportAnalytics(params: Record<string, string | number>): Observable<{ job_id: string } | undefined> {
    return this.api.post<{ job_id: string }>('search/analytics/export', params);
  }

  analytics(params: Record<string, string | number>): Observable<SearchAnalytics | undefined> {
    return this.api.get<SearchAnalytics>('search/analytics', { params });
  }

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
