import { Injectable } from '@angular/core';

import { PermissionKey } from './permission-keys';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';

export type PermissionInput = PermissionKey | readonly PermissionKey[] | null | undefined;

@Injectable({ providedIn: 'root' })
export class PermissionService {
  /**
   * Whether `role` holds `key`.
   *
   * Three cases, in order:
   *
   * 1. **No role** — denied.
   * 2. **`permission_type === ALL`** — granted, whatever the list says. This
   *    mirrors `TenantAdmin::hasPermission()` on the backend.
   * 3. **CUSTOM** — granted only if the list contains the key.
   *
   * The fourth case is the awkward one: a CUSTOM role whose `permissions` is
   * `undefined`. That is not "holds nothing" — it is "the payload never carried
   * the list", which is exactly what login and `/auth/get-info` return, because
   * `BaseTenantRoleResource` omits the field. Treating it as an empty list would
   * hide every nav item and every action from every non-owner, leaving the app
   * unusable; so an unknown list is treated as permissive.
   *
   * That is safe. Frontend permission checks are UX, not security: the server
   * re-checks each request through the `tenantPermission:` middleware and
   * answers 403, which the error interceptor toasts without ending the session.
   * The cost is a visible action that turns out to be denied, not an escalation.
   *
   * `SessionPermissionsHydrator` narrows this window by fetching the real list
   * when the actor is allowed to read their own role, and the proposed backend
   * patch closes it outright.
   */
  has(role: TenantRoleListItem | null | undefined, key: PermissionKey): boolean {
    if (!role) {
      return false;
    }

    if (role.permission_type === TenantRolePermissionType.ALL) {
      return true;
    }

    if (role.permissions === undefined) {
      return true;
    }

    return role.permissions?.includes(key) ?? false;
  }

  hasAny(role: TenantRoleListItem | null | undefined, input: PermissionInput): boolean {
    if (input === null || input === undefined) {
      return true;
    }

    const keys = Array.isArray(input) ? input : [input as PermissionKey];
    return keys.some((key) => this.has(role, key));
  }

  /**
   * Whether gating decisions for `role` are based on a real permission list.
   *
   * `false` means {@link has} is running permissively because the list is
   * unknown, which the UI may surface as a hint rather than silently misleading
   * the user about what they can do.
   */
  isAuthoritative(role: TenantRoleListItem | null | undefined): boolean {
    if (!role) {
      return true;
    }
    return role.permission_type === TenantRolePermissionType.ALL || role.permissions !== undefined;
  }
}
