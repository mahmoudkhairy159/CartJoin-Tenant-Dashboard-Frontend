import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { CurrencyDetail, CurrencyListItem } from '@domain/models/currency.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery, CurrencyListQuery } from '../models/currency-filters.model';
import { CURRENCY_DROPDOWN_PAGE_SIZE, currencyListParams } from './currency-query.util';

/**
 * Currencies — `Modules/Currency/routes/tenant-api.php`, **three read routes**:
 * `index`, `list-dropdown` and `show`.
 *
 * Currencies are platform reference data. A store picks one through
 * `tenant_settings.currency_id`; it cannot add, edit, activate or deactivate
 * one — those routes exist on the admin guard only. Every inherited write is
 * therefore disabled here rather than left reachable by autocomplete.
 *
 * `list-dropdown` is the one route in the module with **no** permission
 * middleware, which is what makes it safe to call from a form gated on an
 * unrelated key.
 */
@Injectable({ providedIn: 'root' })
export class CurrenciesApiService extends CrudApiService<CurrencyDetail, number, CurrencyListItem> {
  /** No create, update or delete for a tenant — and no toggle either. */
  override readonly create = undefined as never;
  override readonly update = undefined as never;
  override readonly updateMultipart = undefined as never;
  override readonly destroy = undefined as never;
  override readonly toggleActive = undefined as never;
  /** No export and no import on this guard. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'currencies');
  }

  listRecords(query: CurrencyListQuery = {}): Observable<Paginated<CurrencyListItem> | undefined> {
    return this.api.get<Paginated<CurrencyListItem>>(this.resourcePath, {
      params: toQueryParams(currencyListParams(query)),
    });
  }

  dropdown(query: CurrencyDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        page: query.page,
        per_page: query.per_page ?? CURRENCY_DROPDOWN_PAGE_SIZE,
        isActive: query.isActive,
      }),
    });
  }

  override listDropdown(search?: string, perPage?: number, page?: number): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search, per_page: perPage, page });
  }
}
