import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { BaseListQuery } from '@shared/utils/list-query';
import { GEO_DROPDOWN_PAGE_SIZE, geoBaseParams } from './geo-query.util';

/** What a picker asks for; structurally `EntitySelectQuery` plus the parent ids. */
export interface GeoDropdownQuery {
  search?: string;
  per_page?: number;
  countryId?: number;
  stateId?: number;
}

/**
 * The half of a geo resource that is identical across countries, states and
 * cities on this guard: the paginated index, and the option feed built from it.
 *
 * **Geography is read-only here.** `Modules/Area/routes/tenant-api.php` exposes
 * `index`, `show` and the two by-parent lookups — and nothing else. There is no
 * create, update, destroy, toggle, export or `list-dropdown`, so every
 * inherited `CrudApiService` method that addresses one is disabled below rather
 * than left reachable by autocomplete.
 *
 * ⚠️ **Two contract details the tenant guard does not share with the platform
 * admin one this was ported from:**
 *
 * 1. **The parent filters are snake_case.** `StateController::listFilters`
 *    reads `country_id` and `CityController::listFilters` reads `country_id`
 *    and `state_id`. A camelCase `countryId` is not rejected — it is silently
 *    dropped, and the list comes back unfiltered, which is how a state picker
 *    ends up offering every state in the world.
 * 2. **`isActive` is pinned server-side.** `GeoReadController::listFilters`
 *    forces `isActive => 1`, so the client never sends it: this surface can
 *    only ever see active reference data, and `show` applies the same rule
 *    (an inactive record is a 404).
 */
export abstract class GeoApiService<
  TDetail extends object,
  TListItem extends object,
  TQuery extends BaseListQuery,
> extends CrudApiService<TDetail, number, TListItem> {
  /** No `POST`, `PUT` or `DELETE` on `/area/*` for this guard. */
  override readonly create = undefined as never;
  override readonly update = undefined as never;
  override readonly updateMultipart = undefined as never;
  override readonly destroy = undefined as never;
  override readonly toggleActive = undefined as never;
  /** No export, in either the async or the synchronous flavour. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  /** No import surface at all. */
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  /**
   * And no `list-dropdown`: that route exists only on the admin guard, so the
   * option feed is projected from the index instead — see {@link dropdown}.
   */
  override readonly listDropdown = undefined as never;

  protected constructor(api: ApiClient, resourcePath: string) {
    super(api, resourcePath);
  }

  /** This level's whitelisted filter params, in the shape the API reads them. */
  protected abstract filterParams(query: TQuery): Record<string, QueryParamValue>;

  /** Projects one row of this level onto a picker option. */
  protected abstract toOption(row: TListItem): DropdownOption;

  /**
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
   * Options for a picker at this level, read from the **index** and projected.
   *
   * There is no `list-dropdown` on this guard, so the alternative to this is a
   * 404. The index is a good substitute: it honours `search` (translated name,
   * plus the code for countries and states), it honours `per_page`, and it
   * takes the parent filter — so a state feed really is narrowed to its
   * country, which is the whole point of a cascade.
   *
   * Always sends an explicit `per_page`, because the platform's default is ten
   * rows: a country picker that trusted it would silently offer ten countries.
   */
  dropdown(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api
      .get<Paginated<TListItem>>(this.resourcePath, {
        params: toQueryParams({
          search: query.search,
          per_page: query.per_page ?? GEO_DROPDOWN_PAGE_SIZE,
          // snake_case: the tenant controllers read these keys and only these.
          country_id: query.countryId,
          state_id: query.stateId,
        }),
      })
      .pipe(
        map((page) =>
          page ? { ...page, items: page.items.map((row) => this.toOption(row)) } : undefined,
        ),
      );
  }
}
