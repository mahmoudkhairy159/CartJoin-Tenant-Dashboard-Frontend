import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TaxDetail, TaxListItem, TaxPayload } from '@domain/models/tax.model';
import { TaxDropdownQuery, TaxListQuery } from '../models/tax-filters.model';
import { TAX_DROPDOWN_PAGE_SIZE, taxListParams } from './tax-query.util';

export interface TaxWriteOptions {
  context?: HttpContext;
}

/**
 * `/taxes` — verified against `Modules/Tax/routes/admin-api.php`.
 *
 * Full CRUD (`apiResource`) plus `GET /list-dropdown`, `GET /export` and
 * `PATCH /{id}/toggle-is-active` — the default verb, so no `toggleActiveVerb`
 * override is needed. The export is the **synchronous** C4 variant: `GET
 * /export` streams the file, there is no job to poll.
 *
 * There is no country feed on this resource. Country options come from
 * `GeoLookupService`, which reads `/area/countries/list-dropdown` and caches it
 * as session reference data.
 */
@Injectable({ providedIn: 'root' })
export class TaxesApiService extends CrudApiService<TaxDetail, number, TaxListItem> {
  constructor() {
    super(inject(ApiClient), 'taxes');
  }

  listRecords(query: TaxListQuery = {}): Observable<Paginated<TaxListItem> | undefined> {
    return this.api.get<Paginated<TaxListItem>>(this.resourcePath, {
      params: toQueryParams(taxListParams(query)),
    });
  }

  createRecord(
    payload: TaxPayload,
    options: TaxWriteOptions = {},
  ): Observable<TaxDetail | undefined> {
    return this.api.post<TaxDetail>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: TaxPayload,
    options: TaxWriteOptions = {},
  ): Observable<TaxDetail | undefined> {
    return this.api.put<TaxDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * `GET /taxes/list-dropdown` — accepts `search`, `isActive` and `countryId`.
   *
   * The platform-admin surface also passes `tenantId`; here the controller
   * force-scopes the feed to the acting store, so it is neither sent nor needed.
   */
  dropdown(query: TaxDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        page: query.page,
        per_page: query.per_page ?? TAX_DROPDOWN_PAGE_SIZE,
        isActive: query.isActive,
        countryId: query.countryId,
      }),
    });
  }

  /** `CrudApiService.listDropdown` narrowed onto {@link dropdown}. */
  override listDropdown(search?: string, perPage?: number, page?: number): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search, per_page: perPage, page });
  }
}
