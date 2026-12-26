import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MAX_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  Faq,
  FaqCategory,
  FaqCategoryPayload,
  FaqPayload,
  FaqReorderPayload,
} from '@domain/models/faq.model';
import { rangeQueryParams, sortQueryParams } from '@shared/utils/list-query';
import {
  FAQ_CATEGORY_SORTABLE_COLUMNS,
  FaqCategoryListQuery,
  FaqListQuery,
} from '../models/faq-filters.model';

/** One page is plenty for a picker; the search narrows it server-side. */
const CATEGORY_OPTIONS_PAGE_SIZE = 100;

export interface FaqWriteOptions {
  context?: HttpContext;
}

/**
 * FAQs, from `Modules/Faqs/routes/tenant-api.php`.
 *
 * `PUT /faqs/reorder` and `PATCH /faqs/{id}/toggle-is-active` are declared
 * **before** the `apiResource`, so `reorder` is not captured as a numeric id.
 * The service mirrors that order of specificity.
 */
@Injectable({ providedIn: 'root' })
export class FaqsApiService extends CrudApiService<Faq, number, Faq> {
  constructor() {
    // PATCH for `toggle-is-active`, matching the route file.
    super(inject(ApiClient), 'faqs', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: FaqListQuery = {}): Observable<Paginated<Faq> | undefined> {
    // `CrudApiService.list` runs `toQueryParams` itself; passing an
    // `HttpParams` here would double-encode.
    return this.list({
      page: query.page,
      per_page: query.per_page,
      search: query.search,
      faqCategoryId: query.faqCategoryId,
      isActive: query.isActive,
      // `FaqFilter::dateRange()` returns the builder untouched for anything
      // that is not `count($dates) === 2`, so the pair goes out as a real
      // `dateRange[0]`/`dateRange[1]` query array, never a joined scalar.
      ...rangeQueryParams('dateRange', query.dateRange),
    });
  }

  listForReorder(): Observable<Faq[]> {
    const listPage = (page: number) =>
      this.list({
        page,
        per_page: MAX_PAGE_SIZE,
        sortBy: 'sort_order',
        sortDirection: 'asc',
      }).pipe(
        map((result) => {
          if (!result) throw new Error('FAQ list did not return a page');
          return result;
        }),
      );

    return listPage(1).pipe(
      expand(({ pagination }) =>
        pagination.current_page < pagination.last_page
          ? listPage(pagination.current_page + 1)
          : EMPTY,
      ),
      reduce((items, page) => {
        items.push(...page.items);
        return items;
      }, [] as Faq[]),
    );
  }

  preview(id: number): Observable<Faq | undefined> {
    return this.api.get<Faq>(`faqs/${id}/preview`);
  }

  setActive(id: number, is_active: 0 | 1): Observable<void | undefined> {
    return this.api.patch<void>(`faqs/${id}/publication`, { is_active });
  }

  createRecord(payload: FaqPayload, options: FaqWriteOptions = {}): Observable<Faq | undefined> {
    return this.api.post<Faq>('faqs', payload, options);
  }

  updateRecord(
    id: number,
    payload: FaqPayload,
    options: FaqWriteOptions = {},
  ): Observable<Faq | undefined> {
    return this.api.put<Faq>(`faqs/${id}`, payload, options);
  }

  /**
   * Submit the complete ordered set fetched for the tenant workspace.
   */
  reorder(payload: FaqReorderPayload, options: FaqWriteOptions = {}): Observable<void | undefined> {
    return this.api.put<void>('faqs/reorder', payload, options);
  }
}

/**
 * FAQ categories.
 *
 * There is **no `list-dropdown`** on this guard, so the FAQ form's category
 * picker reads the list and projects it — heavier per keystroke than a real
 * dropdown, but calling one here would 404.
 */
@Injectable({ providedIn: 'root' })
export class FaqCategoriesApiService extends CrudApiService<FaqCategory, number, FaqCategory> {
  constructor() {
    super(inject(ApiClient), 'faq-categories', { toggleActiveVerb: 'PATCH' });
  }

  preview(id: number): Observable<FaqCategory | undefined> {
    return this.api.get<FaqCategory>(`faq-categories/${id}/preview`);
  }

  setActive(id: number, is_active: 0 | 1): Observable<void | undefined> {
    return this.api.patch<void>(`faq-categories/${id}/publication`, { is_active });
  }

  listRecords(query: FaqCategoryListQuery = {}): Observable<Paginated<FaqCategory> | undefined> {
    return this.list({
      page: query.page,
      per_page: query.per_page,
      search: query.search,
      isActive: query.isActive,
      // A real two-element query array; see `listRecords` on the FAQ service.
      ...rangeQueryParams('dateRange', query.dateRange),
      ...sortQueryParams(query.sort, FAQ_CATEGORY_SORTABLE_COLUMNS),
    });
  }

  createRecord(
    payload: FaqCategoryPayload,
    options: FaqWriteOptions = {},
  ): Observable<FaqCategory | undefined> {
    return this.api.post<FaqCategory>('faq-categories', payload, options);
  }

  updateRecord(
    id: number,
    payload: FaqCategoryPayload,
    options: FaqWriteOptions = {},
  ): Observable<FaqCategory | undefined> {
    return this.api.put<FaqCategory>(`faq-categories/${id}`, payload, options);
  }

  /** Only active categories are offered: a disabled one is not a new home. */
  optionsSource(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listRecords({
      search: query.search,
      per_page: query.per_page ?? CATEGORY_OPTIONS_PAGE_SIZE,
      isActive: 1,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((category) => ({
                id: category.id,
                name: category.name ?? `#${category.id}`,
              })),
            }
          : undefined,
      ),
    );
  }
}
