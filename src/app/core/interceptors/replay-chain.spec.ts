import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('renewal replay through the full interceptor chain', () => {
  let http: HttpTestingController;
  let session: SessionStore;

  beforeEach(() => {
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
        {
          provide: AuthService,
          useValue: {
            refreshToken: vi.fn(() => {
              TestBed.inject(SessionStore).setCredential({
                token: 'fresh-token',
                expiresAt: Date.now() + 600_000,
                refreshableUntil: Date.now() + 600_000,
              });
              return of({
                token: 'fresh-token',
                expiresAt: Date.now() + 600_000,
                refreshableUntil: Date.now() + 600_000,
              });
            }),
            clearSession: vi.fn(),
          },
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'stale-token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
  });

  afterEach(() => http.verify());

  it('replays the held request with the renewed credential, not the expired one', () => {
    TestBed.inject(HttpClient).get(apiUrl('/dashboard')).subscribe();

    const first = http.expectOne(apiUrl('/dashboard'));
    expect(first.request.headers.get('Authorization')).toBe('Bearer stale-token');
    first.flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    const replay = http.expectOne(apiUrl('/dashboard'));
    expect(replay.request.headers.get('Authorization')).toBe('Bearer fresh-token');
    replay.flush({ data: {}, success: true, statusCode: 200 });
  });

  it('preserves Accept-Language on the replayed request', () => {
    TestBed.inject(HttpClient).get(apiUrl('/dashboard')).subscribe();

    http
      .expectOne(apiUrl('/dashboard'))
      .flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    const replay = http.expectOne(apiUrl('/dashboard'));
    expect(replay.request.headers.get('Accept-Language')).toBe('en');
    replay.flush({ data: {}, success: true, statusCode: 200 });
  });
});
