import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UsersApiService } from './users-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('UsersApiService', () => {
  let service: UsersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UsersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the users path and the POST toggle verb', () => {
    service.list().subscribe();
    expectOne('/users', 'GET').flush(page());

    service.show(5).subscribe();
    expectOne('/users/5', 'GET').flush(envelope(user()));

    // Users is the one resource whose toggle is a POST, not a PUT or PATCH.
    service.toggleActive(5).subscribe();
    expectOne('/users/5/toggle-is-active', 'POST').flush(envelope(null));

    service.destroy(5).subscribe();
    expectOne('/users/5', 'DELETE').flush(envelope(null));
  });

  /**
   * `isActive` is the filter the platform-admin screen cannot reach: only the
   * tenant controller forwards the key.
   */
  it('sends the four filters the tenant controller whitelists', () => {
    service.list({ search: 'ada', isActive: 1, blocked: 0, verified: 1 }).subscribe();

    const request = expectOne('/users', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('ada');
    expect(params.get('isActive')).toBe('1');
    expect(params.get('blocked')).toBe('0');
    expect(params.get('verified')).toBe('1');
    expect(params.has('tenantId')).toBe(false);
    expect(params.has('userGroupId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * `UserFilter::createdBetween` is `whereBetween('created_at', $dates)` and
   * bails unless `count($dates) === 2`, so a bare `createdBetween=a,b` scalar
   * is silently ignored — the filter has to ride as the indexed pair.
   */
  it('sends createdBetween as the two-element array Laravel requires', () => {
    service.list({ createdBetween: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = expectOne('/users', 'GET');
    const params = request.request.params;
    expect(params.get('createdBetween[0]')).toBe('2026-08-01');
    expect(params.get('createdBetween[1]')).toBe('2026-08-31');
    expect(params.has('createdBetween')).toBe(false);
    request.flush(page());
  });

  it('omits createdBetween entirely when it is unset', () => {
    service.list({ search: 'ada' }).subscribe();

    const request = expectOne('/users', 'GET');
    const params = request.request.params;
    expect(params.has('createdBetween')).toBe(false);
    expect(params.has('createdBetween[0]')).toBe(false);
    expect(params.has('createdBetween[1]')).toBe(false);
    request.flush(page());
  });

  it('drops a sort the backend would ignore', () => {
    service.list({ sort: { field: 'id', direction: 'asc' } }).subscribe();
    const kept = expectOne('/users', 'GET');
    expect(kept.request.params.get('sortBy')).toBe('id');
    kept.flush(page());
  });

  it('never sends a tenant on create or update', () => {
    service
      .create({
        name: 'Ada Lovelace',
        phone: '+441234567890',
        password: 'Sup3rSecret!',
        password_confirmation: 'Sup3rSecret!',
        is_active: 1,
        blocked: 0,
      })
      .subscribe();

    const createBody = expectOne('/users', 'POST').request.body as Record<string, unknown>;
    expect(Object.keys(createBody)).not.toContain('tenant_id');

    service
      .update(5, { name: 'Ada', phone: '+441234567890', is_active: 1, blocked: 0 })
      .subscribe();

    const updateBody = expectOne('/users/5', 'PUT').request.body as Record<string, unknown>;
    expect(Object.keys(updateBody)).not.toContain('tenant_id');

    http.match(() => true).forEach((request) => request.flush(envelope(user())));
  });

  /** A blank username must be absent, not empty — the observer generates one. */
  it('omits a blank username on create', () => {
    service
      .create({
        name: 'Ada Lovelace',
        username: '   ',
        phone: '+441234567890',
        password: 'Sup3rSecret!',
        password_confirmation: 'Sup3rSecret!',
        is_active: 1,
        blocked: 0,
      })
      .subscribe();

    const body = expectOne('/users', 'POST').request.body as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('username');
    http.match(() => true).forEach((request) => request.flush(envelope(user())));
  });

  /** The update request has no username rule, so sending one is pointless. */
  it('never sends a username on update', () => {
    service
      .update(5, {
        name: 'Ada',
        username: 'ada',
        phone: '+441234567890',
        is_active: 1,
        blocked: 0,
      })
      .subscribe();

    const body = expectOne('/users/5', 'PUT').request.body as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('username');
    http.match(() => true).forEach((request) => request.flush(envelope(user())));
  });

  it('omits both password halves when neither was filled in', () => {
    service
      .update(5, { name: 'Ada', phone: '+441234567890', is_active: 1, blocked: 0, password: '' })
      .subscribe();

    const body = expectOne('/users/5', 'PUT').request.body as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('password');
    expect(Object.keys(body)).not.toContain('password_confirmation');
    http.match(() => true).forEach((request) => request.flush(envelope(user())));
  });

  it('exports with the list filters and without paging', () => {
    service.startExport({ search: 'ada', blocked: 1, page: 3, per_page: 50 }).subscribe();

    const params = expectOne('/users/export', 'POST').request.params;
    expect(params.get('search')).toBe('ada');
    expect(params.get('blocked')).toBe('1');
    expect(params.has('page')).toBe(false);
    expect(params.has('tenantId')).toBe(false);

    http.match(() => true).forEach((request) => request.flush(envelope({ job_id: 'j1' })));
  });

  /** There is no such route on this guard; failing here beats a stray 404. */
  it('refuses to restore an account', () => {
    expect(() => service.restoreAccount()).toThrow();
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

function user() {
  return {
    id: 5,
    name: 'Ada Lovelace',
    username: 'ada',
    phone: '+441234567890',
    email: 'ada@example.com',
    is_active: 1,
    blocked: 0,
    tenant_id: 1,
    deleted_by_user_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    verified_at: null,
    image_url: null,
    preferable_language: 'en',
    dark_mode: 0,
    registered_from: null,
    created_at: null,
    updated_at: null,
    last_login_at: null,
    tenant: null,
  };
}
