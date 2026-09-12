import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { MyStoreApiService } from './my-store-api.service';
import { MyStoreStore } from './my-store.store';
import { apiUrl } from '../../../../testing/api-url';

describe('MyStoreApiService', () => {
  let service: MyStoreApiService;
  let store: MyStoreStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MyStoreApiService);
    store = TestBed.inject(MyStoreStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the singleton paths declared in Modules/Tenant/routes/tenant-api.php', () => {
    service.show().subscribe();
    expectOne('/me', 'GET').flush(envelope(tenant()));

    service
      .update({ en: { name: 'Acme' }, ar: { name: 'أكمي' }, phone: '+201234567890' })
      .subscribe();
    expectOne('/me', 'PUT').flush(envelope(tenant()));

    service.suspensionState().subscribe();
    expectOne('/me/suspension-state', 'GET').flush(
      envelope({ status: 'active', reason: null, remediation: null }),
    );

    service.updateWorkingHours({ working_days: [] }).subscribe();
    expectOne('/me/update-working-hours', 'POST').flush(envelope(tenant()));

    service.updateOwners({ owner_ids: [1] }).subscribe();
    expectOne('/me/update-owners', 'POST').flush(envelope(tenant()));
  });

  /** There is no id in any path, so nothing can name another store. */
  it('never puts an identifier in the path and never sends a tenant scope', () => {
    service.show().subscribe();

    const request = expectOne('/me', 'GET');
    expect(request.request.url).toBe(apiUrl('/me'));
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(envelope(tenant()));
  });

  /**
   * PHP cannot read a `PUT` body from a multipart request, so a logo upload
   * posts with the method override the rest of the application uses.
   */
  it('posts a multipart update with a PUT override', () => {
    const body = new FormData();
    body.append('en[name]', 'Acme');
    service.update(body).subscribe();

    const request = expectOne('/me', 'POST');
    expect((request.request.body as FormData).get('_method')).toBe('PUT');
    request.flush(envelope(tenant()));
  });

  it('feeds every read and write into the session store', () => {
    expect(store.tenant()).toBeNull();

    service.show().subscribe();
    expectOne('/me', 'GET').flush(envelope(tenant()));
    expect(store.name()).toBe('Acme');

    service.updateOwners({ owner_ids: [] }).subscribe();
    expectOne('/me/update-owners', 'POST').flush(envelope({ ...tenant(), name: 'Acme Renamed' }));
    expect(store.name()).toBe('Acme Renamed');
  });

  it('records the suspension state for the shell banner', () => {
    service.suspensionState().subscribe();
    expectOne('/me/suspension-state', 'GET').flush(
      envelope({ status: 'suspended', reason: 'Billing', remediation: 'Pay' }),
    );

    expect(store.isSuspended()).toBe(true);
    expect(store.suspension()?.reason).toBe('Billing');
  });

  /** A banner that flashes on every cold start would be trained away. */
  it('does not claim suspension before the check has answered', () => {
    expect(store.isSuspended()).toBe(false);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function tenant() {
  return {
    id: 1,
    code: 'ACME',
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: 'Acme',
    slug: 'acme',
    email: 'store@example.com',
    phone: '+201234567890',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    users_count: 12,
    translations: [
      { locale: 'en', name: 'Acme', slug: 'acme' },
      { locale: 'ar', name: 'أكمي', slug: 'acme-ar' },
    ],
  };
}
