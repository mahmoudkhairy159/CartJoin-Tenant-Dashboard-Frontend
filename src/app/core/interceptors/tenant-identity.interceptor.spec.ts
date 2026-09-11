import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { tenantIdentityInterceptor } from './tenant-identity.interceptor';
import { apiUrl } from '../../../testing/api-url';

/**
 * Sign-in and password recovery run before a JWT exists, so the backend has no
 * claim to resolve the store from. `ResolvesTenantAuthContext` falls back to an
 * `X-Tenant-ID` header, then to the request's subdomain, and throws if it has
 * neither — verified against the deployed API, where `POST /auth/login` without
 * the header answers 500 and the same call with it answers 401.
 */
describe('tenantIdentityInterceptor', () => {
  let http: HttpTestingController;
  const configuredTenantId = environment.tenantId;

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
    setTenantId(configuredTenantId);
    http.verify();
  });

  /** The environment object is frozen `as const`; tests need to vary the value. */
  function setTenantId(value: number | null): void {
    (environment as { tenantId: number | null }).tenantId = value;
  }

  function get(path: string) {
    TestBed.inject(HttpClient).get(apiUrl(path)).subscribe();
    return http.expectOne(apiUrl(path));
  }

  const preTokenPaths = [
    '/auth/login',
    '/forgot-password',
    '/resend-otp-code',
    '/verify-otp-code',
    '/reset-password',
  ];

  it('names the store on every pre-token auth request', () => {
    setTenantId(7);

    for (const path of preTokenPaths) {
      const request = get(path);
      expect(request.request.headers.get('X-Tenant-ID'), path).toBe('7');
      request.flush({});
    }
  });

  it('sends nothing on a request that carries a token', () => {
    setTenantId(7);

    for (const path of ['/me', '/dashboard/widgets/overview', '/tenant-admins']) {
      const request = get(path);
      expect(request.request.headers.has('X-Tenant-ID'), path).toBe(false);
      request.flush({});
    }
  });

  /**
   * Deployed at `<code>.example.com`, the backend resolves the store from the
   * hostname and the header is unnecessary — so it is not configured and not
   * sent.
   */
  it('sends nothing when the deployment names no store', () => {
    setTenantId(null);

    const request = get('/auth/login');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });

  it('leaves a third-party URL untouched', () => {
    setTenantId(7);

    TestBed.inject(HttpClient).get('https://evil.example.com/auth/login').subscribe();
    const request = http.expectOne('https://evil.example.com/auth/login');

    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });
});
