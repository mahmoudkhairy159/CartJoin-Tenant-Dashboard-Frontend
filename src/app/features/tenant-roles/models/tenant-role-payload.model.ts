import { TenantPermissionKey } from './tenant-permission.model';

export interface TenantRoleTranslationPayload {
  name: string;
  description?: string | null;
}

/**
 * `StoreTenantRoleRequest` / `UpdateTenantRoleRequest`.
 *
 * **No `tenant_id`, on create or update.** The platform-admin dashboard sends it
 * when creating a role for a chosen tenant; here the controller derives it from
 * the authenticated actor and the request rules do not accept it at all. Create
 * and update therefore carry exactly the same fields, which is why there is one
 * type rather than the pair that surface needs.
 *
 * `{locale}.name` is required for every supported locale and unique per locale.
 * `permissions` is required when `permission_type` is `custom` and validated
 * against the merged `tenant_acl` catalogue by `ValidTenantPermissionKeysRule`.
 *
 * Note `permission_type` travels as the **string** `'all' | 'custom'` on write,
 * while it reads back as the int `1 | 2` — the backend cast accepts a string
 * inbound only.
 */
export interface TenantRolePayload {
  en: TenantRoleTranslationPayload;
  ar: TenantRoleTranslationPayload;
  permission_type: 'all' | 'custom';
  permissions?: TenantPermissionKey[];
}

export type TenantRoleCreatePayload = TenantRolePayload;
export type TenantRoleUpdatePayload = TenantRolePayload;
