import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRolesApiService } from './tenant-roles-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TenantRolesApiService', () => {
  let service: TenantRolesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantRolesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/TenantAdmin/routes/tenant-api.php', () => {
    service.list().subscribe();
    expectOne('/tenant-roles', 'GET').flush(page());

    service.show(4).subscribe();
    expectOne('/tenant-roles/4', 'GET').flush(envelope(role()));

    service.listAll().subscribe();
    expectOne('/tenant-roles/all', 'GET').flush(envelope([]));

    service.dropdown().subscribe();
    expectOne('/tenant-roles/list-dropdown', 'GET').flush(page());

    service.create(payload()).subscribe();
    expectOne('/tenant-roles', 'POST').flush(envelope(role()));

    service.update(4, payload()).subscribe();
    expectOne('/tenant-roles/4', 'PUT').flush(envelope(role()));

    service.destroy(4).subscribe();
    expectOne('/tenant-roles/4', 'DELETE').flush(envelope(null));
  });

  /**
   * A store defines its own roles; the controller derives the owning tenant. A
   * `tenant_id` in the body is not merely redundant, it is not in the request
   * rules at all.
   */
  it('sends no tenant scope on any call', () => {
    service.list({ search: 'ops', page: 2 }).subscribe();

    const request = expectOne('/tenant-roles', 'GET');
    expect(request.request.params.get('search')).toBe('ops');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());

    service.create(payload()).subscribe();
    const create = expectOne('/tenant-roles', 'POST');
    expect(Object.keys(create.request.body as object)).not.toContain('tenant_id');
    create.flush(envelope(role()));
  });

  it('emits sort only for a column the backend can order by', () => {
    service.list({ sort: { field: 'created_at', direction: 'desc' } }).subscribe();
    const sorted = expectOne('/tenant-roles', 'GET');
    expect(sorted.request.params.get('sortBy')).toBe('created_at');
    expect(sorted.request.params.get('sortDirection')).toBe('desc');
    sorted.flush(page());

    service
      .list({ sort: { field: 'name' as 'id', direction: 'asc' } })
      .subscribe();
    const unsupported = expectOne('/tenant-roles', 'GET');
    expect(unsupported.request.params.has('sortBy')).toBe(false);
    unsupported.flush(page());
  });

  describe('toPayload', () => {
    it('sends the permission list only for a custom role', () => {
      expect(
        service.toPayload({
          en: { name: 'Ops' },
          ar: { name: 'العمليات' },
          permission_type: TenantRolePermissionType.CUSTOM,
          permissions: ['orders.show', 'orders.show', 'orders.cancel'],
        }),
      ).toEqual({
        en: { name: 'Ops', description: null },
        ar: { name: 'العمليات', description: null },
        permission_type: 'custom',
        permissions: ['orders.show', 'orders.cancel'],
      });
    });

    /**
     * An `all` role must not carry a stale selection: the rule only requires the
     * list for `custom`, and persisting one would resurface it the next time the
     * type was switched back.
     */
    it('omits the permission list entirely for an all role', () => {
      const payload = service.toPayload({
        en: { name: 'Owner' },
        ar: { name: 'المالك' },
        permission_type: TenantRolePermissionType.ALL,
        permissions: ['orders.show'],
      });

      expect(payload.permission_type).toBe('all');
      expect('permissions' in payload).toBe(false);
    });

    it('normalizes a blank description to null rather than an empty string', () => {
      const payload = service.toPayload({
        en: { name: 'Ops', description: '   ' },
        ar: { name: 'العمليات', description: '' },
        permission_type: TenantRolePermissionType.ALL,
      });

      expect(payload.en.description).toBeNull();
      expect(payload.ar.description).toBeNull();
    });
  });

  function expectOne(path: string, method: string) {
    const request = http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
    return request;
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1, from: null, to: null },
  });
}

function role() {
  return {
    id: 4,
    name: 'Ops',
    description: null,
    permission_type: TenantRolePermissionType.CUSTOM,
    permissions: ['orders.show'],
    admins_count: 2,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}

function payload() {
  return {
    en: { name: 'Ops', description: null },
    ar: { name: 'العمليات', description: null },
    permission_type: 'custom' as const,
    permissions: ['orders.show'],
  };
}
