import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ReferenceColor, ReferenceTag } from '@domain/models/reference-data.model';

/** One page is plenty for reference data an operator is skimming. */
const PAGE_SIZE = 50;

export interface ReferenceListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * The platform reference data `Modules/Core` exposes to a tenant admin:
 * colours, tags and the platform configs.
 *
 * Three reads, and each has a wrinkle worth stating:
 *
 * - **colours** accept `search`, `title` and `code` as filters, and default to
 *   ten rows per page — so a size is always sent;
 * - **tags** are **always active-only**: `TagController::index` merges
 *   `['isActive' => 1]` into the filters, so there is nothing to toggle;
 * - **configs** are not paginated at all. `getAllTenantConfigs` answers a map
 *   grouped by section — `general`, `contacts` and `mobile`, pinned — so it is
 *   typed as an unknown payload and flattened for display rather than being
 *   forced into a list shape it does not have.
 *
 * The module's other config routes (`/web`, `/mobile`, `/terms`,
 * `/client-terms`) are subsets of the same data for storefront clients, so
 * nothing here calls them: they would show the operator the same values twice.
 */
@Injectable({ providedIn: 'root' })
export class ReferenceDataApiService {
  private readonly api = inject(ApiClient);

  colors(query: ReferenceListQuery = {}): Observable<Paginated<ReferenceColor> | undefined> {
    return this.api.get<Paginated<ReferenceColor>>('colors', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? PAGE_SIZE,
        search: query.search,
      }),
    });
  }

  tags(query: ReferenceListQuery = {}): Observable<Paginated<ReferenceTag> | undefined> {
    return this.api.get<Paginated<ReferenceTag>>('tags', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? PAGE_SIZE,
        search: query.search,
      }),
    });
  }

  /** A section-grouped map, not a page. */
  configs(): Observable<unknown> {
    return this.api.get<unknown>('configs');
  }
}
