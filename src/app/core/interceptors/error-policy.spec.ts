import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { throwError } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('error policy by status', () => {
  let http: HttpTestingController;
  let auth: { refreshToken: ReturnType<typeof vi.fn>; clearSession: ReturnType<typeof vi.fn> };
  const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };

  beforeEach(() => {
    localStorage.clear();
    toast.error.mockClear();
    auth = {
      refreshToken: vi.fn(() => throwError(() => new Error('renewal failed'))),
      // Mirrors the real implementation: ending the session must actually drop
      // the credential, otherwise the test cannot observe renewal-storm guards.
      clearSession: vi.fn(() => {
        TestBed.inject(SessionStore).clear();
        TestBed.inject(TokenStorage).clear();
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authTokenInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    TestBed.inject(TokenStorage).write({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
  });

  afterEach(() => http.verify());

  // FR-016: getting this wrong logs administrators out of the whole console
  // whenever they open a single page they happen to lack a permission for.
  it('does not sign out on 403 and surfaces a permission message', () => {
    let received: ApiError | undefined;
    TestBed.inject(HttpClient)
      .get(apiUrl('/users'))
      .subscribe({ error: (error: ApiError) => (received = error) });

    http
      .expectOne(apiUrl('/users'))
      .flush(
        { message: 'Forbidden', success: false, statusCode: 403 },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(received?.statusCode).toBe(403);
    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(auth.refreshToken).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('errors.forbidden.toast');
    expect(TestBed.inject(SessionStore).isAuthenticated()).toBe(true);
  });

  it('does not sign out on 404', () => {
    TestBed.inject(HttpClient)
      .get(apiUrl('/users/9999'))
      .subscribe({ error: () => undefined });

    http
      .expectOne(apiUrl('/users/9999'))
      .flush({ message: 'Not found', statusCode: 404 }, { status: 404, statusText: 'Not Found' });

    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(TestBed.inject(SessionStore).isAuthenticated()).toBe(true);
  });

  it('clears the session once and routes to sign-in when renewal fails', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const client = TestBed.inject(HttpClient);
    client.get(apiUrl('/a')).subscribe({ error: () => undefined });
    client.get(apiUrl('/b')).subscribe({ error: () => undefined });

    const expired = { status: 401, statusText: 'Unauthorized' };
    http.expectOne(apiUrl('/a')).flush({ message: 'Expired' }, expired);
    http.expectOne(apiUrl('/b')).flush({ message: 'Expired' }, expired);

    expect(auth.refreshToken).toHaveBeenCalledTimes(1);
    expect(auth.clearSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toEqual(['/auth/login']);
  });

  it('never renews on a 401 from the refresh endpoint itself', () => {
    TestBed.inject(HttpClient)
      .post(apiUrl('/auth/refresh-token'), {})
      .subscribe({ error: () => undefined });

    http
      .expectOne(apiUrl('/auth/refresh-token'))
      .flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.refreshToken).not.toHaveBeenCalled();
  });
});
