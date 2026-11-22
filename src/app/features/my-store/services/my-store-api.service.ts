import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Tenant, TenantSuspensionState, TenantUpdatePayload } from '@domain/models/tenant.model';
import { TenantOwnersPayload } from '@domain/models/tenant-admin.model';
import { UpdateWorkingHoursPayload } from '@domain/models/working-hours.model';
import { MyStoreStore } from './my-store.store';

/**
 * The acting tenant's own record — `Modules/Tenant/routes/tenant-api.php`:
 *
 * ```php
 * GET  /me                       show                 my-tenant-management.show
 * PUT  /me                       update               my-tenant-management.update
 * GET  /me/suspension-state      suspensionState      my-tenant-management.show
 * POST /me/update-working-hours  updateWorkingHours   my-tenant-management.update-working-hours
 * POST /me/update-owners         updateOwners         my-tenant-management.update-owners
 * ```
 *
 * **A singleton, not a collection.** This service composes `ApiClient` rather
 * than extending `CrudApiService<T>`: there is no id in any path, no list, no
 * create and no delete. The store cannot enumerate tenants, cannot open another
 * one, and cannot remove itself. Inheriting the CRUD base would hand callers
 * five methods that map to no endpoint and one — `list()` — that would read as
 * a cross-tenant browse this surface deliberately does not have.
 *
 * The two "update" verbs are **POST, not PUT**, and both are replace-all rather
 * than merge: `update-working-hours` replaces the whole week, and
 * `update-owners` replaces the whole owner set. Sending a partial week or a
 * single owner id silently drops the rest.
 */
@Injectable({ providedIn: 'root' })
export class MyStoreApiService {
  private readonly api = inject(ApiClient);
  private readonly store = inject(MyStoreStore);

  /**
   * The store profile, with owners, the trading week and the user count.
   *
   * Every read refreshes {@link MyStoreStore} so the shell's header and
   * suspension banner follow a save without a second round trip.
   */
  show(): Observable<Tenant | undefined> {
    return this.api.get<Tenant>('me').pipe(tap((tenant) => this.store.set(tenant ?? null)));
  }

  /**
   * `image` makes the payload multipart. `PUT` cannot carry a file through PHP,
   * so `ApiClient` posts with a `_method=PUT` override, exactly as the rest of
   * the application does for file-bearing updates.
   */
  update(
    payload: TenantUpdatePayload | FormData,
    options: { context?: HttpContext } = {},
  ): Observable<Tenant | undefined> {
    const request =
      payload instanceof FormData
        ? this.api.post<Tenant>('me', withMethodOverride(payload), options)
        : this.api.put<Tenant>('me', payload, options);

    return request.pipe(tap((tenant) => this.store.set(tenant ?? null)));
  }

  /**
   * Whether the platform has suspended this store.
   *
   * A suspended store still authenticates, so nothing else on the surface
   * reveals the state — which is why the shell asks on every session.
   */
  suspensionState(): Observable<TenantSuspensionState | undefined> {
    return this.api
      .get<TenantSuspensionState>('me/suspension-state')
      .pipe(tap((state) => this.store.setSuspension(state ?? null)));
  }

  /** Replaces the whole trading week; all seven days travel together. */
  updateWorkingHours(payload: UpdateWorkingHoursPayload): Observable<Tenant | undefined> {
    return this.api
      .post<Tenant>('me/update-working-hours', payload)
      .pipe(tap((tenant) => this.store.set(tenant ?? null)));
  }

  /** Replaces the whole owner set. An empty array is a valid zero-owner store. */
  updateOwners(payload: TenantOwnersPayload): Observable<Tenant | undefined> {
    return this.api
      .post<Tenant>('me/update-owners', payload)
      .pipe(tap((tenant) => this.store.set(tenant ?? null)));
  }

}

/** Laravel reads `PUT` bodies from `_method` when the request is multipart. */
function withMethodOverride(payload: FormData): FormData {
  if (!payload.has('_method')) {
    payload.append('_method', 'PUT');
  }
  return payload;
}
