import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Brand,
  BrandCreatePayload,
  BrandDropdownOption,
  BrandUpdatePayload,
} from '@domain/models/brand.model';
import { BrandDropdownQuery, BrandListQuery } from '../models/brand-filters.model';
import { brandListParams } from './brand-query.util';

/**
 * `Modules/Brand/routes/admin-api.php` — the only Phase 8 resource on its
 * bare path (`/brands`, no module prefix; contrast `/category/categories`).
 *
 * `dateRange` is whitelisted by `indexFilters()` but not exposed, matching the
 * categories/taxes decision: the shared URL-query pipeline carries scalar
 * filters and no shared date-pair control exists yet.
 */
@Injectable({ providedIn: 'root' })
export class BrandsApiService extends CrudApiService<Brand, number, Brand> {
  constructor(api: ApiClient) {
    // PATCH for `toggle-is-active` (route file line 18 — Tenants/Vendors use PUT).
    super(api, 'brands', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BrandListQuery = {}): Observable<Paginated<Brand> | undefined> {
    return this.list(brandListParams(query));
  }

  /**
   * Brands have **no `list-dropdown` route on this guard.**
   *
   * `Modules/Brand/routes/tenant-api.php` registers only the apiResource and
   * `toggle-is-active`; the platform-admin surface adds the dropdown. A picker
   * that needs brand options therefore reads {@link listRecords} with a large
   * `per_page` — slower, but it exists. Calling a dropdown here would 404.
   */
  createRecord(
    payload: BrandCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Brand | undefined> {
    return this.api.post<Brand>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: BrandUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Brand | undefined> {
    const requestBody = toRequestBody(payload);
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<Brand>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Synchronous export (C4 pattern B): `GET /export` streams the `.xlsx`. */
}
