import { I18nService } from '@core/i18n/i18n.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { TenantPermissionsApiService } from './tenant-permissions-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TenantPermissionsApiService', () => {
  let service: TenantPermissionsApiService;
  let session: SessionStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => "en" } },
      ],
    });
    service = TestBed.inject(TenantPermissionsApiService);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
    signIn('token-1');
  });

  afterEach(() => http.verify());

  function signIn(token: string): void {
    session.setCredential({
      token,
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
  }

  /**
   * `GET /permissions`, not the platform-admin dashboard's `/tenant-permissions`
   * — on this guard the tenant catalogue is the only one, so it sits at the
   * unqualified path.
   */
  it('reads the catalogue from /permissions', () => {
    service.catalogue().subscribe();

    const request = http.expectOne(apiUrl('/permissions'));
    expect(request.request.method).toBe('GET');
    request.flush(envelope({}));
  });

  it('orders groups by sort and humanizes translation identifiers', () => {
    let groups: readonly PermissionGroupView[] = [];
    service.catalogue().subscribe((value) => (groups = value));

    http.expectOne(apiUrl('/permissions')).flush(
      envelope({
        orders: {
          name: 'order::app.tenant-acl.orders.orders',
          sort: 100,
          permissions: [{ key: 'orders.show', name: 'order::app.tenant-acl.orders.show' }],
        },
        catalog: {
          name: 'Catalog',
          sort: 10,
          permissions: [{ key: 'catalog.products.show', name: 'View products' }],
        },
      }),
    );

    expect(groups.map((group) => group.slug)).toEqual(['catalog', 'orders']);
    expect(groups[1]?.label).toBe('Orders');
    expect(groups[1]?.permissions[0]).toEqual({ key: 'orders.show', label: 'Show' });
    expect(groups[0]?.permissions[0]?.label).toBe('View products');
  });

  /**
   * The catalogue is merged from every module's `tenant_acl.php`, so one module
   * shipping the wrong shape must not white-screen role editing.
   */
  it('skips a malformed group instead of failing the whole catalogue', () => {
    let groups: readonly PermissionGroupView[] = [];
    service.catalogue().subscribe((value) => (groups = value));

    http.expectOne(apiUrl('/permissions')).flush(
      envelope({
        broken: { name: 'Broken', sort: 1 },
        orders: { name: 'Orders', sort: 2, permissions: [{ key: 'orders.show' }] },
      }),
    );

    expect(groups.map((group) => group.slug)).toEqual(['orders']);
  });

  it('sorts a group with no sort weight last rather than poisoning the comparison', () => {
    let groups: readonly PermissionGroupView[] = [];
    service.catalogue().subscribe((value) => (groups = value));

    http.expectOne(apiUrl('/permissions')).flush(
      envelope({
        unweighted: { name: 'Unweighted', permissions: [{ key: 'a.show' }] },
        first: { name: 'First', sort: 1, permissions: [{ key: 'b.show' }] },
      }),
    );

    expect(groups.map((group) => group.slug)).toEqual(['first', 'unweighted']);
  });

  it('caches for the session and refetches when a different actor signs in', () => {
    service.catalogue().subscribe();
    http.expectOne(apiUrl('/permissions')).flush(envelope({}));

    service.catalogue().subscribe();
    http.expectNone(apiUrl('/permissions'));

    signIn('token-2');
    service.catalogue().subscribe();
    http.expectOne(apiUrl('/permissions')).flush(envelope({}));
  });

  it('retries after a failure rather than caching the error', () => {
    service.catalogue().subscribe({ error: () => undefined });
    http
      .expectOne(apiUrl('/permissions'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    service.catalogue().subscribe();
    http.expectOne(apiUrl('/permissions')).flush(envelope({}));
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}
