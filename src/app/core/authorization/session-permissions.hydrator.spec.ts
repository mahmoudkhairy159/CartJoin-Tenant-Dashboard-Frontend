import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionPermissionsHydrator } from './session-permissions.hydrator';
import { SessionStore } from '@core/auth/session.store';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { apiUrl } from '../../../testing/api-url';
import {
  tenantAdminWithPermissions,
  tenantAdminWithUnknownPermissions,
} from '../../../testing/session.stub';

describe('SessionPermissionsHydrator', () => {
  let hydrator: SessionPermissionsHydrator;
  let session: SessionStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    hydrator = TestBed.inject(SessionPermissionsHydrator);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fills in the permission list the session payload omitted', () => {
    session.setTenantAdmin(tenantAdminWithUnknownPermissions());

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectOne(apiUrl('/tenant-roles/99')).flush({
      success: true,
      statusCode: 200,
      data: {
        id: 99,
        name: 'Operator',
        description: null,
        permission_type: TenantRolePermissionType.CUSTOM,
        permissions: ['orders.show', 'orders.update_status'],
        admins_count: 1,
        created_at: '2026-08-01T09:12:44+00:00',
        updated_at: '2026-08-01T09:12:44+00:00',
        translations: [],
      },
    });

    expect(authoritative).toBe(true);
    expect(session.tenantAdmin()?.role?.permissions).toEqual([
      'orders.show',
      'orders.update_status',
    ]);
  });

  /**
   * The lookup is itself gated on `tenant-roles.show`, which a restricted role
   * may not hold. A 403 is therefore an ordinary outcome, not a fault: it must
   * not toast, must not end the session, and must leave gating permissive.
   */
  it('treats a denied role lookup as an expected outcome', () => {
    session.setTenantAdmin(tenantAdminWithUnknownPermissions());

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    const request = http.expectOne(apiUrl('/tenant-roles/99'));
    request.flush(
      { success: false, statusCode: 403, message: 'denied' },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(authoritative).toBe(false);
    expect(session.tenantAdmin()?.role?.permissions).toBeUndefined();
  });

  it('asks for nothing when the role already grants everything', () => {
    const owner = tenantAdminWithPermissions([]);
    session.setTenantAdmin({
      ...owner,
      role: { ...owner.role!, permission_type: TenantRolePermissionType.ALL, permissions: null },
    });

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(true);
  });

  it('asks for nothing when the list already arrived', () => {
    session.setTenantAdmin(tenantAdminWithPermissions(['orders.show']));

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(true);
  });

  it('asks for nothing when there is no session', () => {
    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(false);
  });
});
