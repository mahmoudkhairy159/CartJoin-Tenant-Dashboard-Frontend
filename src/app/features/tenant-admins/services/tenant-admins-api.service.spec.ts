import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantAdminsApiService } from './tenant-admins-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TenantAdminsApiService', () => {
  let service: TenantAdminsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantAdminsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/TenantAdmin/routes/tenant-api.php', () => {
    service.list().subscribe();
    expectOne('/tenant-admins', 'GET').flush(page());

    service.show(7).subscribe();
    expectOne('/tenant-admins/7', 'GET').flush(envelope(staff()));

    service.create(createPayload()).subscribe();
    expectOne('/tenant-admins', 'POST').flush(envelope(staff()));

    service.update(7, createPayload()).subscribe();
    expectOne('/tenant-admins/7', 'PUT').flush(envelope(staff()));

    service.destroy(7).subscribe();
    expectOne('/tenant-admins/7', 'DELETE').flush(envelope(null));

    service.deactivate(7).subscribe();
    expectOne('/tenant-admins/7/deactivate', 'POST').flush(envelope(null));
  });

  it('sends the four filters the backend implements, and no tenant scope', () => {
    service
      .list({ search: 'sara', roleId: 3, isActive: 1, blocked: 0, deletedByUser: 0, page: 2 })
      .subscribe();

    const request = expectOne('/tenant-admins', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('sara');
    expect(params.get('roleId')).toBe('3');
    expect(params.get('isActive')).toBe('1');
    expect(params.get('blocked')).toBe('0');
    expect(params.get('deletedByUser')).toBe('0');
    expect(params.get('page')).toBe('2');
    // The controller force-scopes the list to the acting tenant.
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  it('never sends tenant_id in a write payload', () => {
    service.create(createPayload()).subscribe();

    const request = expectOne('/tenant-admins', 'POST');
    expect(Object.keys(request.request.body as object)).not.toContain('tenant_id');
    request.flush(envelope(staff()));
  });

  /**
   * A blank password pair on edit means "leave the password alone". Sending the
   * empty strings would fail `min:8` and block every other change on the form.
   */
  it('drops an untouched password pair from an update', () => {
    service.update(7, { ...createPayload(), password: '', password_confirmation: '' }).subscribe();

    const request = expectOne('/tenant-admins/7', 'PUT');
    const body = request.request.body as Record<string, unknown>;
    expect('password' in body).toBe(false);
    expect('password_confirmation' in body).toBe(false);
    request.flush(envelope(staff()));
  });

  it('keeps the password pair when the operator actually set one', () => {
    service
      .update(7, { ...createPayload(), password: 'Strong1!', password_confirmation: 'Strong1!' })
      .subscribe();

    const request = expectOne('/tenant-admins/7', 'PUT');
    expect((request.request.body as Record<string, unknown>)['password']).toBe('Strong1!');
    request.flush(envelope(staff()));
  });

  /**
   * The three bulk routes exist but the guard exposes no status or download
   * route, so nothing could ever collect the result.
   */
  it('exposes no export or import helper', () => {
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.startImport).toBeUndefined();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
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

function staff() {
  return {
    id: 7,
    tenant_id: 1,
    role_id: 3,
    name: 'Sara',
    email: 'sara@example.com',
    phone: '+201234567890',
    image_url: null,
    is_active: 1,
    blocked: 0,
    is_owner: 0,
    deleted_by_user_at: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}

function createPayload() {
  return {
    role_id: 3,
    name: 'Sara',
    email: 'sara@example.com',
    phone: '+201234567890',
    password: 'Strong1!',
    password_confirmation: 'Strong1!',
  };
}
