import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole, TenantRoleListItem } from '@domain/models/tenant-role.model';
import { normalizeOptionalText } from '@shared/utils/text';
import {
  TENANT_ROLE_SORTABLE_COLUMNS,
  TenantRoleListQuery,
} from '../models/tenant-role-filters.model';
import {
  TenantRolePayload,
  TenantRoleTranslationPayload,
} from '../models/tenant-role-payload.model';
import { TenantPermissionKey } from '../models/tenant-permission.model';

export interface TenantRoleWriteOptions {
  context?: HttpContext;
}

/** What the form hands over, before normalization. */
export interface TenantRoleFormValue {
  en: TenantRoleTranslationPayload;
  ar: TenantRoleTranslationPayload;
  permission_type: TenantRolePermissionType;
  permissions?: readonly TenantPermissionKey[] | null;
}

/**
 * The store's own staff roles — `Modules/TenantAdmin/routes/tenant-api.php`:
 *
 * ```php
 * GET    /tenant-roles                index                    tenant-roles.show
 * GET    /tenant-roles/list-dropdown  listDropdown             tenant-roles.show
 * GET    /tenant-roles/all            getAllWithoutPagination  tenant-roles.show
 * POST   /tenant-roles                store                    tenant-roles.create
 * GET    /tenant-roles/{id}           show                     tenant-roles.show
 * PUT    /tenant-roles/{id}           update                   tenant-roles.update
 * DELETE /tenant-roles/{id}           destroy                  tenant-roles.destroy
 * ```
 *
 * A store defines its own roles — this is not the platform admin reaching into
 * a tenant. `tenant_id` appears in no payload and no query: the controller
 * force-scopes every read and derives the owning tenant on every write.
 *
 * There is no export and no `toggle-is-active`; the inherited helpers for both
 * are shadowed below so a caller cannot reach for an endpoint that is not there.
 */
@Injectable({ providedIn: 'root' })
export class TenantRolesApiService extends CrudApiService<TenantRole, number, TenantRoleListItem> {
  /** No role export route exists; shadow the inherited bulk helpers. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  /** Roles have no `is_active` column and no toggle route. */
  override readonly toggleActive = undefined as never;

  constructor() {
    super(inject(ApiClient), 'tenant-roles');
  }

  override list(
    query: TenantRoleListQuery = {},
  ): Observable<Paginated<TenantRoleListItem> | undefined> {
    return this.api.get<Paginated<TenantRoleListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantRoleQueryRecord(query)),
    });
  }

  listAll(
    query: { page?: number; per_page?: number; search?: string } = {},
  ): Observable<Paginated<TenantRoleListItem> | undefined> {
    return this.api.get<Paginated<TenantRoleListItem>>(`${this.resourcePath}/all`, {
      params: toQueryParams({ search: query.search, ...offsetPageParams(query.page, query.per_page) }),
    });
  }

  /** `{ id, name }` pairs for the staff form's role field. */
  dropdown(search?: string): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search }),
    });
  }

  override create(
    payload: TenantRolePayload,
    options?: TenantRoleWriteOptions,
  ): Observable<TenantRole | undefined>;
  override create(payload: Partial<TenantRole> | FormData): Observable<TenantRole | undefined>;
  override create(
    payload: TenantRolePayload | Partial<TenantRole> | FormData,
    options: TenantRoleWriteOptions = {},
  ): Observable<TenantRole | undefined> {
    return this.api.post<TenantRole>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: TenantRolePayload,
    options?: TenantRoleWriteOptions,
  ): Observable<TenantRole | undefined>;
  override update(id: number, payload: Partial<TenantRole>): Observable<TenantRole | undefined>;
  override update(
    id: number,
    payload: TenantRolePayload | Partial<TenantRole>,
    options: TenantRoleWriteOptions = {},
  ): Observable<TenantRole | undefined> {
    return this.api.put<TenantRole>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * Create and update take the same shape here, so one converter serves both.
   *
   * An `all` role sends **no** `permissions` key at all rather than an empty
   * array: the request rule only requires the list for `custom`, and sending a
   * stale selection alongside `all` would persist a list that grants nothing
   * extra but reappears in the editor the next time the type is switched back.
   */
  toPayload(value: TenantRoleFormValue): TenantRolePayload {
    const translations = {
      en: normalizeTranslation(value.en),
      ar: normalizeTranslation(value.ar),
    };

    if (value.permission_type === TenantRolePermissionType.ALL) {
      return { ...translations, permission_type: 'all' };
    }

    return {
      ...translations,
      permission_type: 'custom',
      permissions: Array.from(new Set(value.permissions ?? [])),
    };
  }
}

function toTenantRoleQueryRecord(query: TenantRoleListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function allowedSort(sort: TenantRoleListQuery['sort']): TenantRoleListQuery['sort'] | undefined {
  return sort && TENANT_ROLE_SORTABLE_COLUMNS.includes(sort.field) ? sort : undefined;
}

function normalizeTranslation(
  translation: TenantRoleTranslationPayload,
): TenantRoleTranslationPayload {
  return {
    name: translation.name,
    description: normalizeOptionalText(translation.description),
  };
}
