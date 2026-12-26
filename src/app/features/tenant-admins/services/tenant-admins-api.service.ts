import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { TenantAdmin, TenantAdminListItem } from '@domain/models/tenant-admin.model';
import {
  TENANT_ADMIN_SORTABLE_COLUMNS,
  TenantAdminListQuery,
} from '../models/tenant-admin-filters.model';
import {
  TenantAdminCreatePayload,
  TenantAdminUpdatePayload,
} from '../models/tenant-admin-payload.model';

export interface TenantAdminWriteOptions {
  context?: HttpContext;
}

/**
 * The store's staff accounts — `Modules/TenantAdmin/routes/tenant-api.php`:
 *
 * ```php
 * GET    /tenant-admins                 index          tenant-admins.show
 * POST   /tenant-admins                 store          tenant-admins.create
 * GET    /tenant-admins/{id}            show           tenant-admins.show
 * PUT    /tenant-admins/{id}            update         tenant-admins.update
 * DELETE /tenant-admins/{id}            destroy        tenant-admins.destroy
 * POST   /tenant-admins/{id}/deactivate deactivate     tenant-admins.destroy
 * POST   /tenant-admins/export                 export         tenant-admins.export
 * GET    /tenant-admins/export/{job}/status    exportStatus   tenant-admins.export
 * GET    /tenant-admins/export/{job}/download  download       tenant-admins.export
 * POST   /tenant-admins/import                 import         tenant-admins.import
 * POST   /tenant-admins/import/validate        importValidate tenant-admins.import
 * ```
 *
 * Two routes the platform-admin surface has are **absent** here:
 * `tenant-admins/tenant/{tenantId}` (a cross-tenant list, removed by the tenant
 * audit because it took an arbitrary id and never checked it against the
 * caller's own tenant) and `{id}/restore-account`. A store can deactivate a
 * staff member but cannot undo a self-closed account.
 *
 * **Export is the User module's contract, byte for byte** — `POST /export`
 * answers `202 {job_id, status: 'QUEUED', estimated_count}` (400 when nothing
 * matches), status polls until a terminal state, download streams the xlsx.
 * The inherited async helpers are therefore used as-is; see {@link startExport}
 * for the filter payload.
 *
 * **Import is dispatch-only.** The two routes exist and return a queued-job
 * result, but this guard exposes no `import/validate/{job}/status` — so nothing
 * can collect the preview. Its inherited helpers are shadowed rather than wired
 * to a half-contract that would leave the operator staring at a spinner that
 * never resolves. There is no synchronous export route either.
 */
@Injectable({ providedIn: 'root' })
export class TenantAdminsApiService extends CrudApiService<
  TenantAdmin,
  number,
  TenantAdminListItem
> {
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'tenant-admins');
  }

  override list(
    query: TenantAdminListQuery = {},
  ): Observable<Paginated<TenantAdminListItem> | undefined> {
    return this.api.get<Paginated<TenantAdminListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantAdminQueryRecord(query)),
    });
  }

  override create(
    payload: TenantAdminCreatePayload,
    options?: TenantAdminWriteOptions,
  ): Observable<TenantAdmin | undefined>;
  override create(payload: Partial<TenantAdmin> | FormData): Observable<TenantAdmin | undefined>;
  override create(
    payload: TenantAdminCreatePayload | Partial<TenantAdmin> | FormData,
    options: TenantAdminWriteOptions = {},
  ): Observable<TenantAdmin | undefined> {
    if (isFormData(payload)) {
      return this.api.post<TenantAdmin>(this.resourcePath, payload, options);
    }
    return this.api.post<TenantAdmin>(this.resourcePath, toRequestBody(payload), options);
  }

  override update(
    id: number,
    payload: TenantAdminUpdatePayload,
    options?: TenantAdminWriteOptions,
  ): Observable<TenantAdmin | undefined>;
  override update(id: number, payload: Partial<TenantAdmin>): Observable<TenantAdmin | undefined>;
  override update(
    id: number,
    payload: TenantAdminUpdatePayload | Partial<TenantAdmin>,
    options: TenantAdminWriteOptions = {},
  ): Observable<TenantAdmin | undefined> {
    const requestBody = toRequestBody(withoutBlankPassword(payload));
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<TenantAdmin>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /**
   * The export carries the current list filters so the file matches the
   * screen. The controller forwards the query straight into the filter class,
   * so the params are filter-method names (`roleId`, `isActive`, …) — paging
   * and sort are deliberately omitted, and the store is stamped server-side.
   */
  override startExport(
    query: TenantAdminListQuery = {},
  ): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toTenantAdminExportRecord(query));
  }

  /**
   * Deactivates a staff account without deleting it.
   *
   * Gated on `tenant-admins.destroy`, not `.update` — the backend groups it with
   * removal because the effect on the holder is the same.
   */
  deactivate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/deactivate`);
  }
}

function toTenantAdminQueryRecord(query: TenantAdminListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    roleId: query.roleId,
    isActive: query.isActive,
    blocked: query.blocked,
    deletedByUser: query.deletedByUser,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function toTenantAdminExportRecord(query: TenantAdminListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    roleId: query.roleId,
    isActive: query.isActive,
    blocked: query.blocked,
    deletedByUser: query.deletedByUser,
  };
}

function allowedSort(sort: TenantAdminListQuery['sort']): TenantAdminListQuery['sort'] | undefined {
  return sort && TENANT_ADMIN_SORTABLE_COLUMNS.includes(sort.field) ? sort : undefined;
}

function withoutBlankPassword<TPayload extends object>(payload: TPayload): TPayload {
  const { password, password_confirmation, ...rest } = payload as TPayload & {
    password?: string | null;
    password_confirmation?: string | null;
  };
  const changesPassword = !!password?.trim() || !!password_confirmation?.trim();
  return (
    changesPassword
      ? { ...rest, password: password ?? '', password_confirmation: password_confirmation ?? '' }
      : rest
  ) as TPayload;
}
