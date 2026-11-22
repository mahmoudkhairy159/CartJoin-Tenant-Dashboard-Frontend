import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { BranchLifecycleChange, BranchLifecyclePreview, TenantBranch, TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { TenantBranchStatus } from '@domain/enums/tenant-branch-status';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { sortQueryParams } from '@shared/utils/list-query';
import {
  TENANT_BRANCH_SORTABLE_COLUMNS,
  TenantBranchListQuery,
} from '../models/tenant-branch-filters.model';
import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../models/tenant-branch-payload.model';

/** One page is plenty for a picker; search narrows it server-side. */
const BRANCH_OPTIONS_PAGE_SIZE = 50;

export interface TenantBranchWriteOptions {
  context?: HttpContext;
}

export interface StaffBranchAccess {
  restricted: boolean;
  branch_ids: number[];
}

/** Accepts a stale `tenant_id` so a form model can never resubmit it (FR-022). */
export type TenantBranchUpdateInput = TenantBranchUpdatePayload & {
  tenant_id?: number | null;
};

/**
 * Branches have no active state and no `toggle-is-active` route (R-105), so —
 * unlike every resource cloned from the Admins blueprint — this service is
 * constructed **without** a `toggleActiveVerb`, and the inherited
 * {@link toggleActive} is overridden to throw rather than address a route that
 * does not exist.
 *
 * No `importFileValidator` is registered either: the base class turns whatever
 * the validator returns into an error *message*, but the shared branch/tenant
 * validator returns a failure *code* (`'tooLarge'`). The import dialog owns
 * that mapping, so the check lives there and only there.
 */
@Injectable({ providedIn: 'root' })
export class TenantBranchesApiService extends CrudApiService<
  TenantBranch,
  number,
  TenantBranchListItem
> {
  constructor(api: ApiClient) {
    super(api, 'tenant-branches');
  }

  removalPreview(id: number) {
    return this.api.get<BranchLifecyclePreview>(`${this.resourcePath}/${id}/removal-preview`);
  }

  changeLifecycle(id: number, payload: BranchLifecycleChange) {
    return this.api.put<TenantBranch>(`${this.resourcePath}/${id}/lifecycle`, payload);
  }

  staffAccess(id: number) {
    return this.api.get<StaffBranchAccess>(`${this.resourcePath}/staff-access/${id}`);
  }

  updateStaffAccess(id: number, payload: StaffBranchAccess) {
    return this.api.put<StaffBranchAccess>(`${this.resourcePath}/staff-access/${id}`, payload);
  }

  override list(
    query: TenantBranchListQuery = {},
  ): Observable<Paginated<TenantBranchListItem> | undefined> {
    return this.api.get<Paginated<TenantBranchListItem>>(this.resourcePath, {
      params: toQueryParams(toBranchQueryRecord(query)),
    });
  }

  override create(
    payload: TenantBranchCreatePayload,
    options?: TenantBranchWriteOptions,
  ): Observable<TenantBranch | undefined>;
  override create(payload: Partial<TenantBranch> | FormData): Observable<TenantBranch | undefined>;
  override create(
    payload: TenantBranchCreatePayload | Partial<TenantBranch> | FormData,
    options: TenantBranchWriteOptions = {},
  ): Observable<TenantBranch | undefined> {
    return this.api.post<TenantBranch>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: TenantBranchUpdateInput,
    options?: TenantBranchWriteOptions,
  ): Observable<TenantBranch | undefined>;
  override update(id: number, payload: Partial<TenantBranch>): Observable<TenantBranch | undefined>;
  override update(
    id: number,
    payload: TenantBranchUpdateInput | Partial<TenantBranch>,
    options: TenantBranchWriteOptions = {},
  ): Observable<TenantBranch | undefined> {
    return this.api.put<TenantBranch>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * Not a route on this resource (R-105). Overridden to fail loudly at the
   * call site instead of issuing a 404 that looks like a missing record.
   */
  override toggleActive(): never {
    throw new Error('Tenant branches have no active state; there is no toggle-is-active route.');
  }

  /**
   * Options for a branch picker, built from the list.
   *
   * Branches have no `list-dropdown` route on this guard, so this projects the
   * index the way the brand picker does. Used by the inventory location form,
   * where a location may point at one of the store's own branches.
   */
  optionsSource(
    query: { search?: string; page?: number; per_page?: number; status?: TenantBranchStatus } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.list({
      search: query.search,
      page: query.page,
      status: query.status,
      per_page: query.per_page ?? BRANCH_OPTIONS_PAGE_SIZE,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items
                .filter((branch) => query.status === undefined || query.status === branch.status)
                .map((branch) => ({
                  id: branch.id,
                  name: branch.name || `#${branch.id}`,
                })),
            }
          : undefined,
      ),
    );
  }

  /** No branch export route exists on this guard. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
}

/**
 * The branch index query includes search, paging and optional status.
 *
 * `tenantId` is absent because the controller overwrites it with the acting
 * store. `createdBetween`, `createdBy` and `updatedBy` are absent because the
 * controller accepts them but `TenantBranchFilter` implements no matching
 * method, so they would silently return the unfiltered collection.
 * `sortBy`/`sortDirection` go through `handleIndex`, so they are forwarded
 * when the field is one `BaseController` accepts.
 */
function toBranchQueryRecord(query: TenantBranchListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    status: query.status,
    ...sortQueryParams(query.sort, TENANT_BRANCH_SORTABLE_COLUMNS),
  };
}
