import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { workspaceAuthOptions } from '@core/auth/workspace-auth-context';
import { environment } from '../../../environments/environment';
import { tenantIdentityInterceptor } from './tenant-identity.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('tenantIdentityInterceptor', () => {
  let http: HttpTestingController;
  const configuredTenantCode = environment.tenantCode;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tenantIdentityInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    setTenantCode(configuredTenantCode);
    http.verify();
  });

  function setTenantCode(value: string | null): void {
    (environment as { tenantCode: string | null }).tenantCode = value;
  }

  function get(path: string, workspace?: string) {
    TestBed.inject(HttpClient).get(apiUrl(path), workspaceAuthOptions(workspace)).subscribe();
    return http.expectOne(apiUrl(path));
  }

  const preTokenPaths = [
    '/auth/login',
    '/forgot-password',
    '/resend-otp-code',
    '/verify-otp-code',
    '/reset-password',
  ];

  it('uses the dedicated store for sign-in and every recovery step', () => {
    setTenantCode('TEN001');

    for (const path of preTokenPaths) {
      const request = get(path, 'another-store');
      expect(request.request.headers.get('X-Tenant-Code'), path).toBe('TEN001');
      request.flush({});
    }
  });

  it('uses the entered workspace on a shared dashboard', () => {
    setTenantCode(null);

    const request = get('/auth/login', '  Other-Store ');
    expect(request.request.headers.get('X-Tenant-Code')).toBe('other-store');
    request.flush({});
  });

  it('keeps invitation acceptance tied to the workspace in the invitation', () => {
    setTenantCode('TEN001');

    const request = get('/auth/accept-invitation', 'other-store');
    expect(request.request.headers.get('X-Tenant-Code')).toBe('other-store');
    request.flush({});
  });

  it('sends nothing on a request that carries a token', () => {
    setTenantCode('TEN001');

    for (const path of ['/me', '/dashboard/widgets/overview', '/tenant-admins']) {
      const request = get(path);
      expect(request.request.headers.has('X-Tenant-Code'), path).toBe(false);
      request.flush({});
    }
  });

  it('sends no workspace header when none is selected', () => {
    setTenantCode(null);

    const request = get('/auth/login');
    expect(request.request.headers.has('X-Tenant-Code')).toBe(false);
    request.flush({});
  });

  it('leaves a third-party URL untouched', () => {
    setTenantCode('TEN001');

    TestBed.inject(HttpClient).get('https://evil.example.com/auth/login').subscribe();
    const request = http.expectOne('https://evil.example.com/auth/login');

    expect(request.request.headers.has('X-Tenant-Code')).toBe(false);
    request.flush({});
  });
});
