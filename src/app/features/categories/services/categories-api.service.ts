import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { withEntityDetails } from '@shared/components/entity-select/entity-select-options.service';
import { Injectable, inject } from '@angular/core';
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
import { CategoryDropdownQuery, CategoryListQuery } from '../models/category-filters.model';
import { categoryListParams } from './category-query.util';

/**
 * `Modules/Category/routes/admin-api.php` — every path carries the module
 * prefix `category/categories`, while the permission keys stay `categories.*`.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesApiService extends CrudApiService<Category, number, Category> {
  readonly pickerSource = withEntityDetails(
    (query) => this.dropdown(query),
    (id, context) => this.show(id, { context }),
  );

  constructor() {
    // PATCH for `toggle-is-active` (route file line 19 — same irregularity as
    // Brands and Taxes; Tenants and Vendors use PUT).
    super(inject(ApiClient), 'category/categories', { toggleActiveVerb: 'PATCH' });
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
    return this.api.get<Paginated<CategoryDropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page,
        page: query.page,
        excludeSubtreeId: query.excludeSubtreeId,
        parentId: query.parentId,
        isActive: query.isActive,
      }),
    });
  }

  /** Convenience source for `entity-select`, typed as its shared option shape. */
  dropdownSource(
    query: CategoryDropdownQuery = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown(query);
  }

  tree(
    query: { parentId?: number; page?: number; per_page?: number } = {},
  ): Observable<Paginated<CategoryTreeNode> | undefined> {
    return this.api.get<Paginated<CategoryTreeNode>>(`${this.resourcePath}/tree`, {
      params: toQueryParams({ parent_id: query.parentId, ...offsetPageParams(query.page, query.per_page) }),
    });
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
