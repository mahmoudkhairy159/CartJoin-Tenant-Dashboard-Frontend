import { withEntityDetails } from '@shared/components/entity-select/entity-select-options.service';
/**
 * Customer accounts, from `Modules/User/routes/tenant-api.php`.
 *
 * Two routes the platform-admin surface has that this one does not:
 *
 * - **No `restore-account`.** A customer who deleted their own account cannot
 *   be brought back from the store's dashboard.
 * - **`GET /users/tenant/{tenantId}` exists but is useless here.** The
 *   controller 404s unless the id equals the acting store's, and the plain
 *   index is already scoped to it. It is not wrapped; calling it would be a
 *   tenant id on the wire for no gain.
 *
 * Everything else — the POST toggle verb, the async export and import, the
 * filter-method-named export params — matches the admin surface.
 *
 * The inherited `listDropdown()` is the one call here that is **unguarded
 * beyond authentication**: the controller applies no `tenantPermission` to it,
 * which is what lets the customer-group members editor fill its picker without
 * holding `users.show`.
 */
import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { User } from '@domain/models/user.model';
import { validateUserImportFile } from '@shared/validators/user.validators';
import { UserListQuery } from '../models/user-filters.model';
import { USER_SORTABLE_COLUMNS } from '../pages/user-list/user-list-view';
import { UserCreatePayload, UserUpdatePayload } from '../models/user-payload.model';

export interface UserWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class UsersApiService extends CrudApiService<User, number> {
  readonly pickerSource = withEntityDetails(
    (query) => this.listDropdown(query.search),
    (id, context) => this.show(id, { context }),
  );

  constructor(api: ApiClient) {
    super(api, 'users', {
      // POST /users/{id}/toggle-is-active — Users is the one POST toggle
      // resource; see the verb table in CrudApiService (rule 13).
      toggleActiveVerb: 'POST',
      importFileValidator: validateUserImportFile,
    });
  }

  override list(query: UserListQuery = {}): Observable<Paginated<User> | undefined> {
    return this.api.get<Paginated<User>>(this.resourcePath, {
      params: toQueryParams(toUserQueryRecord(query)),
    });
  }

  override create(
    payload: UserCreatePayload,
    options?: UserWriteOptions,
  ): Observable<User | undefined>;
  override create(payload: Partial<User> | FormData): Observable<User | undefined>;
  override create(
    payload: UserCreatePayload | Partial<User> | FormData,
    options: UserWriteOptions = {},
  ): Observable<User | undefined> {
    if (isFormData(payload)) {
      return this.api.post<User>(this.resourcePath, payload, options);
    }

    const requestBody = toRequestBody(toCreateRequestPayload(payload));
    return this.api.post<User>(this.resourcePath, requestBody, options);
  }

  override update(
    id: number,
    payload: UserUpdatePayload,
    options?: UserWriteOptions,
  ): Observable<User | undefined>;
  override update(id: number, payload: Partial<User>): Observable<User | undefined>;
  override update(
    id: number,
    payload: UserUpdatePayload | Partial<User>,
    options: UserWriteOptions = {},
  ): Observable<User | undefined> {
    const requestBody = toRequestBody(toUpdateRequestPayload(payload));
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<User>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /**
   * Declared only to fail loudly. `restore-account` is a platform-admin route
   * with no tenant counterpart, and a feature ported from that surface would
   * otherwise call it and get a 404 that reads like a missing customer.
   */
  restoreAccount(): never {
    throw new Error('The tenant guard has no restore-account route for customers.');
  }

  /**
   * The export carries the current list filters so the file matches the
   * screen. `exportFilters()` forwards `$request->all()` straight into
   * `UserFilter`, so the params must be filter-method names (`blocked`,
   * `isActive`, …) — paging and sort params are deliberately omitted, and the
   * store is stamped server-side as everywhere else.
   */
  override startExport(query: UserListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toUserExportRecord(query));
  }
}

function toUserQueryRecord(query: UserListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    blocked: query.blocked,
    verified: query.verified,
    // `whereBetween` needs the indexed pair; a bare scalar is discarded.
    ...rangeQueryParams('createdBetween', query.createdBetween),
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function toUserExportRecord(query: UserListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    isActive: query.isActive,
    blocked: query.blocked,
    verified: query.verified,
    // `exportFilters()` forwards `$request->all()`, so the range reaches the
    // export as well as the list.
    ...rangeQueryParams('createdBetween', query.createdBetween),
  };
}

function allowedSort(sort: UserListQuery['sort']): UserListQuery['sort'] | undefined {
  return sort && (USER_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)
    ? sort
    : undefined;
}

/**
 * Create: a blank `username` is omitted entirely so `UserObserver::creating()`
 * generates one server-side — an empty string would persist as-is.
 */
function toCreateRequestPayload(
  payload: UserCreatePayload | Partial<User>,
): UserCreatePayload | Partial<User> {
  const { username, ...rest } = payload as UserCreatePayload;
  const trimmedUsername = typeof username === 'string' ? username.trim() : undefined;

  return trimmedUsername ? { ...rest, username: trimmedUsername } : rest;
}

/**
 * Update: `username` is never sent — `UpdateUserRequest` has no rule for it,
 * so the server drops it anyway — and blank password halves are omitted so a
 * skipped password change is not validated as a mismatched pair.
 */
function toUpdateRequestPayload(payload: UserUpdatePayload | Partial<User>): UserUpdatePayload {
  const {
    username: _username,
    password,
    password_confirmation,
    ...rest
  } = payload as UserUpdatePayload;
  const requestPayload = { ...rest } as UserUpdatePayload;
  const changesPassword = hasText(password) || hasText(password_confirmation);

  if (changesPassword) {
    requestPayload.password = password ?? '';
    requestPayload.password_confirmation = password_confirmation ?? '';
  }

  return requestPayload;
}

function hasText(value: string | null | undefined): boolean {
  return !!value?.trim();
}
