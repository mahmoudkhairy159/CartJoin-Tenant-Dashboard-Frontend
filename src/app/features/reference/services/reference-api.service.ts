import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';

/** Matches `entity-select`'s own page size, so both resolve from one window. */
const DROPDOWN_PAGE_SIZE = 50;

/**
 * The `list-dropdown` endpoints that feed pickers in features which do not own
 * the underlying resource.
 *
 * A price list names a currency; a user group names customers. Neither feature
 * manages those records, and neither should reach into a feature that does not
 * exist yet. This holds the read-only dropdown calls until the owning features
 * land, and it grows one method per picker rather than one per phase.
 *
 * Both endpoints below are **unguarded beyond authentication**: neither
 * `CurrencyController::listDropdown` nor `UserController::listDropdown`
 * declares a `tenantPermission` middleware, so any signed-in tenant admin can
 * fill these pickers regardless of whether they can open the currency or
 * customer screens themselves. That is what makes it safe to use them from a
 * form gated on a different key.
 */
@Injectable({ providedIn: 'root' })
export class ReferenceApiService {
  private readonly api = inject(ApiClient);

  /**
   * `GET currencies/list-dropdown`.
   *
   * A price list must name a currency that is active — `StorePriceListRequest`
   * validates `exists:currencies,id` with `is_active = 1` — so an inactive one
   * would be a 422 the operator could not have predicted.
   */
  currencyOptions(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('currencies/list-dropdown', {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? DROPDOWN_PAGE_SIZE,
        isActive: 1,
      }),
    });
  }

  /** `GET users/list-dropdown` — customers of the acting store. */
  customerOptions(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('users/list-dropdown', {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? DROPDOWN_PAGE_SIZE,
      }),
    });
  }
}
