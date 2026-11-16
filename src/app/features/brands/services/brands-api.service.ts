import { withEntityDetails } from '@shared/components/entity-select/entity-select-options.service';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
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
 */
/** One page is plenty for a picker; the search narrows it server-side. */
const BRAND_OPTIONS_PAGE_SIZE = 50;

@Injectable({ providedIn: 'root' })
export class BrandsApiService extends CrudApiService<Brand, number, Brand> {
  readonly pickerSource = withEntityDetails(
    (query) => this.optionsSource(query),
    (id, context) => this.show(id, { context }),
  );

  constructor(api: ApiClient) {
    // PATCH for `toggle-is-active` (route file line 18 — Tenants/Vendors use PUT).
    super(api, 'brands', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BrandListQuery = {}): Observable<Paginated<Brand> | undefined> {
    return this.list(brandListParams(query));
  }

  /**
   * Options for a brand picker, built from the list.
   *
   * Brands have **no `list-dropdown` route on this guard** —
   * `Modules/Brand/routes/tenant-api.php` registers only the apiResource and
   * `toggle-is-active`, while the platform-admin surface adds the dropdown. So
   * a picker reads the list and projects it. Heavier per keystroke than a real
   * dropdown, but it is what exists; calling one here would 404.
   *
   * Only active brands are offered: a disabled brand is not something to newly
   * attach a product to.
   */
  optionsSource(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listRecords({
      search: query.search,
      per_page: query.per_page ?? BRAND_OPTIONS_PAGE_SIZE,
      isActive: 1,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((brand) => ({
                id: brand.id,
                name: brand.name ?? `#${brand.id}`,
              })),
            }
          : undefined,
      ),
    );
  }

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
