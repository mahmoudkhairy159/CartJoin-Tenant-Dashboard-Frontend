import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SessionStore } from '@core/auth/session.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole } from '@domain/models/tenant-role.model';

/** Compatibility fallback for a session response without explicit role permissions. */
@Injectable({ providedIn: 'root' })
export class SessionPermissionsHydrator {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);

  /**
   * Resolves to `true` when the session now holds an authoritative permission
   * list. Unknown permissions do not grant UI access.
   */
  hydrate(): Observable<boolean> {
    const tenantAdmin = this.session.tenantAdmin();
    const role = tenantAdmin?.role;

    // Nothing to resolve: no session, an ALL role (which grants everything
    // regardless), or a list that already arrived.
    if (!tenantAdmin || !role) {
      return of(false);
    }
    if (role.permission_type === TenantRolePermissionType.ALL) {
      return of(true);
    }
    if (role.permissions !== undefined) {
      return of(true);
    }

    return this.api
      .get<TenantRole>(`/tenant-roles/${role.id}`, {
        context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
      })
      .pipe(
        map((resolved) => {
          if (!resolved || resolved.permissions === undefined) {
            return false;
          }

          this.session.setTenantAdmin({
            ...tenantAdmin,
            role: { ...role, permissions: resolved.permissions },
          });
          return true;
        }),
        catchError(() => of(false)),
      );
  }
}
