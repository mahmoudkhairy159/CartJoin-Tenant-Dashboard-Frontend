import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  CmsPage,
  CmsPagePayload,
  CmsPageStatusPayload,
  ContentBlock,
  ContentBlockPayload,
  NavigationMenu,
  NavigationMenuPayload,
} from '@domain/models/cms.model';
import { rangeQueryParams, sortQueryParams } from '@shared/utils/list-query';
import {
  CMS_PAGE_SORTABLE_COLUMNS,
  CONTENT_BLOCK_SORTABLE_COLUMNS,
  CmsPageListQuery,
  ContentBlockListQuery,
  NAVIGATION_MENU_SORTABLE_COLUMNS,
  NavigationMenuListQuery,
} from '../models/cms-filters.model';

/** One page is plenty for a link picker; the search narrows it server-side. */
const LINK_OPTIONS_PAGE_SIZE = 100;

export interface CmsWriteOptions {
  context?: HttpContext;
}

/**
 * CMS pages, from `Modules/CMS/routes/tenant-api.php`.
 *
 * Every path sits under the module's own `/cms` prefix — `cms/pages`, not
 * `pages` — which is why the resource path is spelled out rather than derived
 * from the resource name.
 *
 * ⚠️ **The three lifecycle routes answer a message, not the page.**
 * `CmsPageController::applyTransition` returns `messageResponse(...)`, so none
 * of them can be used to refresh a screen — a caller re-reads. They also
 * report an **illegal transition as 422** and a missing page as 404, so the two
 * are distinguishable.
 */
@Injectable({ providedIn: 'root' })
export class CmsPagesApiService extends CrudApiService<CmsPage, number, CmsPage> {
  constructor() {
    super(inject(ApiClient), 'cms/pages');
  }

  listRecords(query: CmsPageListQuery = {}): Observable<Paginated<CmsPage> | undefined> {
    return this.list({
      page: query.page,
      per_page: query.per_page,
      search: query.search,
      status: query.status,
      // `CmsPageFilter::dateRange()` returns the builder untouched for anything
      // that is not `count($dates) === 2`, so the pair goes out as a real
      // `dateRange[0]`/`dateRange[1]` query array, never a joined scalar.
      ...rangeQueryParams('dateRange', query.dateRange),
      ...sortQueryParams(query.sort, CMS_PAGE_SORTABLE_COLUMNS),
    });
  }

  createRecord(
    payload: CmsPagePayload,
    options: CmsWriteOptions = {},
  ): Observable<CmsPage | undefined> {
    return this.api.post<CmsPage>('cms/pages', payload, options);
  }

  updateRecord(
    id: number,
    payload: CmsPagePayload,
    options: CmsWriteOptions = {},
  ): Observable<CmsPage | undefined> {
    return this.api.put<CmsPage>(`cms/pages/${id}`, payload, options);
  }

  /** `POST /publish` — draft → published. No body. */
  publish(id: number, options: CmsWriteOptions = {}, revision?: number): Observable<void | undefined> {
    return this.api.post<void>(`cms/pages/${id}/publish`, revision === undefined ? undefined : { revision }, options);
  }

  /** `POST /archive` — takes the page off the storefront. No body. */
  archive(id: number, options: CmsWriteOptions = {}): Observable<void | undefined> {
    return this.api.post<void>(`cms/pages/${id}/archive`, undefined, options);
  }

  /**
   * `PATCH /status` — the generic form, and the **only** way back to draft
   * from archived. `publish` and `archive` are the two shorthands for the
   * moves they name.
   */
  transitionStatus(
    id: number,
    payload: CmsPageStatusPayload,
    options: CmsWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.patch<void>(`cms/pages/${id}/status`, payload, options);
  }

  /**
   * Page options for a menu item's link picker.
   *
   * There is **no `list-dropdown`** on this guard, so this reads the page list
   * and projects it. The label is the page title with its slug appended,
   * because two pages may share a title across locales but never a slug.
   */
  optionsSource(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listRecords({
      search: query.search,
      per_page: query.per_page ?? LINK_OPTIONS_PAGE_SIZE,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((record) => ({
                id: record.id,
                name: record.title
                  ? `${record.title} (${record.slug ?? record.id})`
                  : `#${record.id}`,
              })),
            }
          : undefined,
      ),
    );
  }
}

/** Reusable content blocks. PATCH for `toggle-is-active`, per the route file. */
@Injectable({ providedIn: 'root' })
export class ContentBlocksApiService extends CrudApiService<ContentBlock, number, ContentBlock> {
  constructor() {
    super(inject(ApiClient), 'cms/content-blocks', { toggleActiveVerb: 'PATCH' });
  }

  changeVisibility(id: number, revision: number, active: boolean): Observable<void | undefined> {
    const path = 'cms/content-blocks/' + id;
    return active
      ? this.api.post<void>(path + '/publish', { revision })
      : this.api.put<void>(path, { revision, is_active: 0 });
  }

  listRecords(query: ContentBlockListQuery = {}): Observable<Paginated<ContentBlock> | undefined> {
    return this.list({
      page: query.page,
      per_page: query.per_page,
      search: query.search,
      type: query.type,
      isActive: query.isActive,
      // A real two-element query array; see `listRecords` on the page service.
      ...rangeQueryParams('dateRange', query.dateRange),
      ...sortQueryParams(query.sort, CONTENT_BLOCK_SORTABLE_COLUMNS),
    });
  }

  createRecord(
    payload: ContentBlockPayload,
    options: CmsWriteOptions = {},
  ): Observable<ContentBlock | undefined> {
    return this.api.post<ContentBlock>('cms/content-blocks', payload, options);
  }

  updateRecord(
    id: number,
    payload: ContentBlockPayload,
    options: CmsWriteOptions = {},
  ): Observable<ContentBlock | undefined> {
    return this.api.put<ContentBlock>(`cms/content-blocks/${id}`, payload, options);
  }
}

/**
 * Navigation menus and their nested items.
 *
 * `show` is the only route that resolves each item's link target — the index
 * serialises the raw `(entity_type, entity_id)` pair — so the editor always
 * reads the record rather than working from a list row.
 */
@Injectable({ providedIn: 'root' })
export class NavigationMenusApiService extends CrudApiService<
  NavigationMenu,
  number,
  NavigationMenu
> {
  constructor() {
    super(inject(ApiClient), 'cms/navigation-menus', { toggleActiveVerb: 'PATCH' });
  }

  changeVisibility(id: number, revision: number, active: boolean): Observable<void | undefined> {
    const path = 'cms/navigation-menus/' + id;
    return active
      ? this.api.post<void>(path + '/publish', { revision })
      : this.api.put<void>(path, { revision, is_active: 0 });
  }

  listRecords(
    query: NavigationMenuListQuery = {},
  ): Observable<Paginated<NavigationMenu> | undefined> {
    return this.list({
      page: query.page,
      per_page: query.per_page,
      search: query.search,
      location: query.location,
      isActive: query.isActive,
      // A real two-element query array; see `listRecords` on the page service.
      ...rangeQueryParams('dateRange', query.dateRange),
      ...sortQueryParams(query.sort, NAVIGATION_MENU_SORTABLE_COLUMNS),
    });
  }

  createRecord(
    payload: NavigationMenuPayload,
    options: CmsWriteOptions = {},
  ): Observable<NavigationMenu | undefined> {
    return this.api.post<NavigationMenu>('cms/navigation-menus', payload, options);
  }

  /**
   * ⚠️ Sending `items` **replaces the whole set**: every existing item the
   * payload does not name is deleted. Callers that only rename a menu omit the
   * key entirely rather than sending an empty array, which would wipe it.
   */
  updateRecord(
    id: number,
    payload: NavigationMenuPayload,
    options: CmsWriteOptions = {},
  ): Observable<NavigationMenu | undefined> {
    return this.api.put<NavigationMenu>(`cms/navigation-menus/${id}`, payload, options);
  }
}
