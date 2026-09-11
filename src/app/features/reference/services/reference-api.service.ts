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
 * A price list names a currency, and no feature owns currencies yet — they are
 * reference data due in a later phase. This holds the read-only dropdown calls
 * until the owning feature lands, and hands each one over when it does. The
 * customer picker started here and now goes through `UsersApiService`.
 *
 * The endpoint below is **unguarded beyond authentication**:
 * `CurrencyController::listDropdown` declares no `tenantPermission`, so any
 * signed-in tenant admin can fill the picker regardless of whether they could
 * open a currency screen. That is what makes it safe to call from a form gated
 * on a different key.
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
}
