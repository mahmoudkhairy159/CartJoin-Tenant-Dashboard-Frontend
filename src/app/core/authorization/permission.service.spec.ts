import { TestBed } from '@angular/core/testing';

import { PermissionKey } from './permission-keys';
import { PermissionService } from './permission.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';

describe('PermissionService', () => {
  let service: PermissionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PermissionService);
  });

  it('grants every key for permission type all', () => {
    expect(service.has(role(TenantRolePermissionType.ALL, null), 'settings.manage')).toBe(true);
  });

  it('respects the explicit list for custom roles', () => {
    const custom = role(TenantRolePermissionType.CUSTOM, ['dashboard.show']);

    expect(service.has(custom, 'dashboard.show')).toBe(true);
    expect(service.has(custom, 'settings.manage')).toBe(false);
  });

  it('grants nothing for a missing role and treats multi-segment keys as opaque', () => {
    expect(service.has(null, 'dashboard.show')).toBe(false);
    expect(
      service.has(
        role(TenantRolePermissionType.CUSTOM, ['catalog.products.publish']),
        'catalog.products.show',
      ),
    ).toBe(false);
  });

  describe('when the permission list never arrived', () => {
    // `BaseTenantRoleResource` omits `permissions`, so this is the shape a
    // CUSTOM role actually has right after sign-in. Denying would blank the
    // whole shell; the server still enforces every request.
    const unknown: TenantRoleListItem = {
      id: 1,
      name: 'Operator',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
    };

    it('is permissive rather than hiding the entire application', () => {
      expect(service.has(unknown, 'dashboard.show')).toBe(true);
      expect(service.has(unknown, 'settings.manage')).toBe(true);
    });

    it('reports that gating is not authoritative', () => {
      expect(service.isAuthoritative(unknown)).toBe(false);
      expect(service.isAuthoritative(role(TenantRolePermissionType.CUSTOM, []))).toBe(true);
      expect(service.isAuthoritative(role(TenantRolePermissionType.ALL, null))).toBe(true);
      expect(service.isAuthoritative(null)).toBe(true);
    });

    it('still denies when the list arrived and is empty', () => {
      expect(service.has(role(TenantRolePermissionType.CUSTOM, []), 'dashboard.show')).toBe(false);
    });
  });

  describe('hasAny', () => {
    const custom = role(TenantRolePermissionType.CUSTOM, ['dashboard.show']);

    it('treats an absent requirement as no requirement', () => {
      expect(service.hasAny(custom, null)).toBe(true);
      expect(service.hasAny(custom, undefined)).toBe(true);
    });

    it('needs only one key of a list', () => {
      expect(service.hasAny(custom, ['settings.manage', 'dashboard.show'])).toBe(true);
      expect(service.hasAny(custom, ['settings.manage', 'orders.show'])).toBe(false);
    });
  });
});

function role(
  permissionType: TenantRolePermissionType,
  permissions: PermissionKey[] | null,
): TenantRoleListItem {
  return {
    id: 1,
    name: 'Role',
    description: null,
    permission_type: permissionType,
    permissions,
  };
}
