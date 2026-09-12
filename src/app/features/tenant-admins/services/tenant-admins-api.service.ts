import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { TenantAdmin, TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { TenantAdminListQuery } from '../models/tenant-admin-filters.model';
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
 * POST   /tenant-admins/export          export         tenant-admins.export
 * POST   /tenant-admins/import          import         tenant-admins.import
 * POST   /tenant-admins/import/validate importValidate tenant-admins.import
 * ```
 *
 * Two routes the platform-admin surface has are **absent** here:
 * `tenant-admins/tenant/{tenantId}` (a cross-tenant list, removed by the tenant
 * audit because it took an arbitrary id and never checked it against the
 * caller's own tenant) and `{id}/restore-account`. A store can deactivate a
 * staff member but cannot undo a self-closed account.
 *
 * **Export and import are dispatch-only.** The three routes exist and return a
 * queued-job result, but this guard exposes no `export/{job}/status` and no
 * `export/{job}/download` — so nothing can poll the job or fetch the file. The
 * inherited helpers for both are shadowed rather than wired to a half-contract
 * that would leave the operator staring at a spinner that never resolves.
 */
@Injectable({ providedIn: 'root' })
export class TenantAdminsApiService extends CrudApiService<
  TenantAdmin,
  number,
  TenantAdminListItem
> {
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor(api: ApiClient) {
    super(api, 'tenant-admins');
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

function allowedSort(sort: TenantAdminListQuery['sort']): TenantAdminListQuery['sort'] | undefined {
  return sort && ['id', 'created_at', 'updated_at'].includes(sort.field) ? sort : undefined;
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
