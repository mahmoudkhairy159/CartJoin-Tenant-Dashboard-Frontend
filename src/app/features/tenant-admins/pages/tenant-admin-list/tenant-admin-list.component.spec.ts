import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { TENANT_ADMIN_PERMISSIONS } from '../../tenant-admins.permissions';
import { TenantAdminListComponent } from './tenant-admin-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('TenantAdminListComponent', () => {
  let fixture: ComponentFixture<TenantAdminListComponent>;
  let http: HttpTestingController;

  function setUp(permissions: readonly PermissionKey[]): void {
    TestBed.configureTestingModule({
      imports: [TenantAdminListComponent],
      providers: [
        provideRouter([{ path: 'tenant-admins', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith(permissions);
  }

  /** Renders the list, answering the staff page and any role-filter lookup. */
  function render(): void {
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/tenant-admins') && r.method === 'GET')
      .flush(emptyPage());
    http.match((r) => r.url.startsWith(apiUrl('/tenant-roles'))).forEach((r) => r.flush(roles()));
    fixture.detectChanges();
  }

  function exportStart(): HTMLButtonElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('[data-testid="export-start"]');
  }

  it('offers the export to a role holding tenant-admins.export', () => {
    setUp([TENANT_ADMIN_PERMISSIONS.show, TENANT_ADMIN_PERMISSIONS.export]);
    render();

    expect(exportStart()).not.toBeNull();
  });

  it('hides the export from a role that may only view staff', () => {
    setUp([TENANT_ADMIN_PERMISSIONS.show]);
    render();

    expect(exportStart()).toBeNull();
  });

  /**
   * The button dispatches `POST /tenant-admins/export` carrying the list's
   * current filters as query params — no paging, no body, no tenant scope.
   */
  it('dispatches the export on the async route with no tenant scope', () => {
    setUp([TENANT_ADMIN_PERMISSIONS.show, TENANT_ADMIN_PERMISSIONS.export]);
    render();

    exportStart()!.click();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/tenant-admins/export') && r.method === 'POST',
    );
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.body).toBeFalsy();
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({
      success: true,
      statusCode: 202,
      data: { job_id: 'job-1', status: 'QUEUED', estimated_count: 3 },
    });
  });
});

function emptyPage() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1, from: null, to: null },
    },
  };
}

function roles() {
  return { success: true, statusCode: 200, data: [] };
}
