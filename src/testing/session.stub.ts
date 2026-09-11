import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';

/**
 * A signed-in tenant admin holding exactly `permissions` — the setup every
 * permission-gating spec needs, so no feature has to re-declare the fixture.
 */
export function signInWith(permissions: readonly PermissionKey[]): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setTenantAdmin(tenantAdminWithPermissions(permissions));
  return session;
}

/** A signed-in owner whose role grants everything, for "no gate applies" cases. */
export function signInAsOwner(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setTenantAdmin({
    ...tenantAdminWithPermissions([]),
    is_owner: 1,
    role: { ...roleWith([]), permission_type: TenantRolePermissionType.ALL, permissions: null },
  });
  return session;
}

export function tenantAdminWithPermissions(permissions: readonly PermissionKey[]): TenantAdmin {
  return {
    id: 1,
    tenant_id: 1,
    role_id: 99,
    name: 'Tenant Admin 1',
    username: 'tenant_admin_1',
    email: 'tenant-admin@example.com',
    phone: '+201234567890',
    birth_date: null,
    image_url: null,
    email_verified_at: null,
    phone_verified_at: null,
    is_active: 1,
    blocked: 0,
    is_owner: 0,
    deleted_by_user_at: null,
    last_login_at: null,
    last_failed_login_at: null,
    login_attempts: 0,
    address: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: roleWith(permissions),
    created_by: null,
    updated_by: null,
  };
}

/**
 * A CUSTOM role carrying an explicit list.
 *
 * Note this is deliberately more informative than the real login payload:
 * `BaseTenantRoleResource` omits `permissions`, which makes gating permissive
 * until `SessionPermissionsHydrator` fills it in. Specs assert the gated
 * behaviour, so they start from the hydrated state. Use
 * {@link tenantAdminWithUnknownPermissions} to exercise the permissive path.
 */
export function roleWith(permissions: readonly PermissionKey[]): TenantRoleListItem {
  return {
    id: 99,
    name: 'Operator',
    description: null,
    permission_type: TenantRolePermissionType.CUSTOM,
    permissions: [...permissions],
    admins_count: 1,
  };
}

/** The `/auth/get-info` shape: a CUSTOM role whose permission list never arrived. */
export function tenantAdminWithUnknownPermissions(): TenantAdmin {
  const tenantAdmin = tenantAdminWithPermissions([]);
  const { permissions: _dropped, ...role } = roleWith([]);
  return { ...tenantAdmin, role };
}

/** The `POST /auth/login` shape: no role at all, because nothing was eager-loaded. */
export function tenantAdminWithoutRole(): TenantAdmin {
  const { role: _dropped, ...tenantAdmin } = tenantAdminWithPermissions([]);
  return tenantAdmin;
}
