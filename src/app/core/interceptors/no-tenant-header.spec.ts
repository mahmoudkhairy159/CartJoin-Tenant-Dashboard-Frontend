import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';
import { apiUrl } from '../../../testing/api-url';

/**
 * `X-Tenant-ID` is redundant once a token exists: the acting tenant is a claim
 * inside the JWT, resolved server-side by `InitializeCurrentTenant`. Sending it
 * anyway is at best noise and at worst a mismatch the backend rejects, so no
 * authenticated request may carry it.
 *
 * The five pre-token auth paths are the documented exception — there is no
 * claim to read yet — and `tenantIdentityInterceptor` owns that case. It is not
 * in this chain, so nothing here should produce the header at all.
 */
describe('tenant header contract', () => {
  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            authTokenInterceptor,
            localeInterceptor,
            loadingInterceptor,
            errorInterceptor,
          ]),
        ),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => 'en' } },
        { provide: AuthService, useValue: { refreshToken: vi.fn() } },
      ],
    });
    TestBed.inject(SessionStore).setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
  }

  it('does not send X-Tenant-ID from the interceptor chain', () => {
    configure();

    TestBed.inject(HttpClient).get(apiUrl('/dashboard/widgets/overview')).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(
      apiUrl('/dashboard/widgets/overview'),
    );

    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });

  it('sends the bearer token and language, and nothing tenant-scoped', () => {
    configure();

    TestBed.inject(HttpClient).get(apiUrl('/me')).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(apiUrl('/me'));

    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    expect(request.request.headers.get('Accept-Language')).toBe('en');
    for (const header of request.request.headers.keys()) {
      expect(header.toLowerCase()).not.toContain('tenant');
    }
    request.flush({});
  });
});
