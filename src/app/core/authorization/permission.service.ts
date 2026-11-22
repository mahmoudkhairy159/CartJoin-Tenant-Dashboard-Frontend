import { Injectable } from '@angular/core';

import { PermissionKey } from './permission-keys';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';

export type PermissionInput = PermissionKey | readonly PermissionKey[] | null | undefined;

@Injectable({ providedIn: 'root' })
export class PermissionService {
  has(role: TenantRoleListItem | null | undefined, key: PermissionKey): boolean {
    return role?.permission_type === TenantRolePermissionType.ALL
      || (role?.permission_type === TenantRolePermissionType.CUSTOM
        && (role.permissions?.includes(key) ?? false));
  }

  hasAny(role: TenantRoleListItem | null | undefined, input: PermissionInput): boolean {
    if (input === null || input === undefined) {
      return true;
    }

    const keys = Array.isArray(input) ? input : [input as PermissionKey];
    return keys.some((key) => this.has(role, key));
  }

  isAuthoritative(role: TenantRoleListItem | null | undefined): boolean {
    return !role || role.permission_type === TenantRolePermissionType.ALL || role.permissions !== undefined;
  }
}
