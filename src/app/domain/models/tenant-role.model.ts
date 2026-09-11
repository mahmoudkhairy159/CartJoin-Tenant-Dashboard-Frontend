import { PermissionKey } from '@core/authorization/permission-keys';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';

/**
 * One role row.
 *
 * Tenant role resources expose neither `tenant_id` nor `tenant`: on this surface
 * the acting tenant is implicit in the JWT, so the owning tenant is deliberately
 * unknowable to the client.
 *
 * `permissions` is **optional on purpose**. The backend has two role shapes:
 *
 * | Resource                  | Used by                                  | `permissions` |
 * |---------------------------|------------------------------------------|---------------|
 * | `BaseTenantRoleResource`  | login, `/auth/get-info`, admin list rows  | absent        |
 * | `TenantRoleResource`      | `GET /tenant-roles/{id}`                  | present       |
 *
 * So the signed-in actor's own role arrives WITHOUT its permission list. See
 * {@link PermissionService} for how that is handled, and
 * `tenant-dashboard-frontend-documentation/backend-patches/` for the proposed fix.
 */
export interface TenantRoleListItem {
  id: number;
  name: string;
  description: string | null;
  permission_type: TenantRolePermissionType;
  /** Absent on `BaseTenantRoleResource`; `null` means "an ALL role holds no explicit list". */
  permissions?: PermissionKey[] | null;
  admins_count?: number;
}

export interface TenantRoleTranslation {
  locale: 'en' | 'ar';
  name: string;
  description: string | null;
}

/** Detail response from `GET /tenant-roles/{id}` — the only shape that carries permissions. */
export interface TenantRole extends TenantRoleListItem {
  permissions: PermissionKey[] | null;
  admins_count: number;
  created_at: string;
  updated_at: string;
  translations: TenantRoleTranslation[];
}
