import { HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { BaseListQuery } from '@shared/utils/list-query';
import { GEO_DROPDOWN_PAGE_SIZE, geoBaseParams } from './geo-query.util';

/** Request options a form supplies for a write (it renders its own 403). */
export interface GeoWriteOptions {
  context?: HttpContext;
}

/** What a picker asks for; structurally `EntitySelectQuery` plus the parent ids. */
export interface GeoDropdownQuery {
  search?: string;
  per_page?: number;
  countryId?: number;
  stateId?: number;
}

/**
 * The half of a geo resource that is genuinely identical across countries,
 * states and cities: paging, dropdown feeds and the synchronous export.
 *
 * The three subclasses differ only in `resourcePath` and in which filter keys
 * they whitelist, which is exactly what {@link filterParams} expresses. Writing
 * the same forty lines three times is what Principle I forbids; a generic base
 * with one abstract hook is the smallest thing that removes the duplication
 * without hiding the per-level differences.
 *
 * The base `CrudApiService` defaults are correct for all three: the toggle
 * really is `PATCH …/toggle-is-active`. Export, however, is **synchronous** on
 * this module — `GET /export` streams the file — so {@link exportFile} is the
 * export entry point and the inherited async `startExport()` / `exportStatus()`
 * / `downloadExport()` address routes that do not exist here and are never
 * called.
 *
 * Deliberately unwired: `GET /area/states/country/{id}`,
 * `GET /area/cities/country/{id}` and `GET /area/cities/state/{id}`. They
 * return the full row shape but accept no `search`, no `isActive` and no
 * filters of any kind, and cap at ten rows — everything a picker needs comes
 * from `list-dropdown` instead. See `specs/006-geo-areas/research.md` R3.
 */
export abstract class GeoApiService<
  TDetail extends object,
  TListItem extends object,
  TQuery extends BaseListQuery,
  TPayload extends object,
> extends CrudApiService<TDetail, number, TListItem> {
  protected constructor(api: ApiClient, resourcePath: string) {
    super(api, resourcePath);
  }

  /** This level's whitelisted filter params. Never emit an unbacked key. */
  protected abstract filterParams(query: TQuery): Record<string, QueryParamValue>;

  /**
   * `POST …` — 201, message-only. Resolves `undefined`; there is no id to read
   * back.
   *
   * Named apart from the base class's loosely-typed `create()` so this level's
   * real payload type is enforced at every call site rather than widened to
   * `Partial<TDetail>`.
   */
  createRecord(payload: TPayload, options: GeoWriteOptions = {}): Observable<TDetail | undefined> {
    return this.api.post<TDetail>(this.resourcePath, payload, options);
  }

  /**
   * `PUT …/{id}` — 200, message-only.
   *
   * A full replacement: no rule in this module is `sometimes`, so every
   * required field must be present on every update.
   */
  updateRecord(
    id: number,
    payload: TPayload,
    options: GeoWriteOptions = {},
  ): Observable<TDetail | undefined> {
    return this.api.put<TDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * `GET …` with only this level's whitelisted params.
   *
   * Named apart from `CrudApiService.list()` rather than overriding it: the
   * base signature takes a loose `Record<string, QueryParamValue>`, and
   * narrowing a parameter in an override is unsound (a caller holding the base
   * type could pass anything). Every geo call site uses this method.
   */
  listRecords(query: TQuery = {} as TQuery): Observable<Paginated<TListItem> | undefined> {
    return this.api.get<Paginated<TListItem>>(this.resourcePath, {
      params: toQueryParams({ ...geoBaseParams(query), ...this.filterParams(query) }),
    });
  }

  /**
   * Options for a picker at this level.
   *
   * Always sends an explicit `per_page`, because the platform's default is ten
   * rows ordered `created_at desc` — a country picker that trusted it would
   * silently offer ten arbitrary countries.
   *
   * Never sends `isActive`. The admin guard is exempt from the global active
   * scope, so this feed legitimately returns inactive rows, and that is what
   * keeps a record whose parent was later deactivated editable: pinning
   * `isActive=1` would leave such a form rendering `#12` instead of a name.
   */
  dropdown(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? GEO_DROPDOWN_PAGE_SIZE,
        countryId: query.countryId,
        stateId: query.stateId,
      }),
    });
  }

  /** `CrudApiService.listDropdown` narrowed onto {@link dropdown}. */
  override listDropdown(search?: string): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search });
  }

  /**
   * Synchronous export: `GET …/export` streams an `.xlsx`, or answers 400 with
   * a JSON envelope when the filtered set is empty. The caller reads the blob
   * as text in that case — see `ExportButtonComponent` in sync mode.
   *
   * The platform's `exportFilters()` is `request()->all()`, so the export
   * honours exactly the filters the list is showing. Paging params are dropped:
   * an export of "page 3" is never what the operator meant.
   */
  exportFile(query: TQuery = {} as TQuery): Observable<Blob> {
    const { page: _page, per_page: _perPage, ...listParams } = geoBaseParams(query);

    return this.downloadSyncExport({ ...listParams, ...this.filterParams(query) });
  }
}
