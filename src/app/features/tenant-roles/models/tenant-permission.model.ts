/**
 * Tenant-staff permissions are a different runtime catalogue from the
 * platform-admin `PermissionKey` union. Keep these values opaque and never
 * conflate, parse, or construct them (R-202).
 */
export type TenantPermissionKey = string;

export interface TenantPermissionEntry {
  key: TenantPermissionKey;
  name?: string;
  label?: string;
}

export interface TenantPermissionGroup {
  name: string;
  sort: number;
  permissions: TenantPermissionEntry[];
}

export type TenantPermissionCatalogue = Record<string, TenantPermissionGroup>;
