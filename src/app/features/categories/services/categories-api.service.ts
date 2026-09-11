import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Category,
  CategoryCreatePayload,
  CategoryDropdownOption,
  CategoryTreeNode,
  CategoryUpdatePayload,
} from '@domain/models/category.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  CategoryDropdownQuery,
  CategoryListQuery,
} from '../models/category-filters.model';
import { categoryListParams } from './category-query.util';

/**
 * `Modules/Category/routes/admin-api.php` — every path carries the module
 * prefix `category/categories`, while the permission keys stay `categories.*`.
 *
 * `dateRange` is whitelisted by `indexFilters()` but deliberately not exposed:
 * the shared URL-query list pipeline carries scalar filters, and no Tagus form
 * primitive in this app renders a date pair yet. A `dateRange[from]/[to]`
 * filter can be added when that shared control exists — the endpoint already
 * accepts it.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesApiService extends CrudApiService<
  Category,
  number,
  Category
> {
  constructor(api: ApiClient) {
    // PATCH for `toggle-is-active` (route file line 19 — same irregularity as
    // Brands and Taxes; Tenants and Vendors use PUT).
    super(api, 'category/categories', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: CategoryListQuery = {}): Observable<Paginated<Category> | undefined> {
    return this.list(categoryListParams(query));
  }

  /**
   * `GET /category/categories/list-dropdown` — hard-filtered to active rows
   * server-side (`CategoryRepository::listForDropdown()` chains `->active()`),
   * so an inactive category can never be picked as a parent from this feed.
   */
  dropdown(
    query: CategoryDropdownQuery = {},
  ): Observable<Paginated<CategoryDropdownOption> | undefined> {
    return this.api.get<Paginated<CategoryDropdownOption>>(
      `${this.resourcePath}/list-dropdown`,
      {
        params: toQueryParams({
          search: query.search,
          per_page: query.per_page,
          parentId: query.parentId,
          isActive: query.isActive,
        }),
      },
    );
  }

  /** Convenience source for `entity-select`, typed as its shared option shape. */
  dropdownSource(query: CategoryDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown(query);
  }

  /**
   * The whole category tree for the acting store — a flat, unpaginated array of
   * roots with recursive `children`.
   *
   * `Tenant\CategoryController::tree()` takes no argument at all — it calls
   * `getTree($this->resolvedTenantId())` — so unlike the platform-admin
   * equivalent there is no tenant to pass and no gate to pass it through.
   */
  tree(): Observable<CategoryTreeNode[] | undefined> {
    return this.api.get<CategoryTreeNode[]>(`${this.resourcePath}/tree`);
  }

  createRecord(
    payload: CategoryCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Category | undefined> {
    return this.api.post<Category>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: CategoryUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Category | undefined> {
    const requestBody = toRequestBody(payload);
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<Category>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Synchronous export (C4 pattern B): `GET /export` streams the `.xlsx`. */
}
