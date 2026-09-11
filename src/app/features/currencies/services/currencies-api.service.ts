import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { CurrencyDetail, CurrencyListItem, CurrencyPayload } from '@domain/models/currency.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery, CurrencyListQuery } from '../models/currency-filters.model';
import {
  CURRENCY_DROPDOWN_PAGE_SIZE,
  currencyListParams,
} from './currency-query.util';

export interface CurrencyWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class CurrenciesApiService extends CrudApiService<CurrencyDetail, number, CurrencyListItem> {
  constructor(api: ApiClient) {
    super(api, 'currencies');
  }

  listRecords(
    query: CurrencyListQuery = {},
  ): Observable<Paginated<CurrencyListItem> | undefined> {
    return this.api.get<Paginated<CurrencyListItem>>(this.resourcePath, {
      params: toQueryParams(currencyListParams(query)),
    });
  }

  createRecord(
    payload: CurrencyPayload,
    options: CurrencyWriteOptions = {},
  ): Observable<CurrencyDetail | undefined> {
    return this.api.post<CurrencyDetail>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: CurrencyPayload,
    options: CurrencyWriteOptions = {},
  ): Observable<CurrencyDetail | undefined> {
    return this.api.put<CurrencyDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  dropdown(
    query: CurrencyDropdownQuery = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? CURRENCY_DROPDOWN_PAGE_SIZE,
        isActive: query.isActive,
      }),
    });
  }

  override listDropdown(search?: string): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search });
  }

  activate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/activate`, undefined);
  }

  deactivate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/deactivate`, undefined);
  }
}

