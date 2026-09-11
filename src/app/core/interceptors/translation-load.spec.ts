import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';

describe('translation catalogue loading through the real interceptor chain', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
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
        provideTranslateService({
          fallbackLang: 'en',
          lang: 'en',
          loader: provideTranslateHttpLoader({ prefix: '/i18n/', suffix: '.json' }),
        }),
      ],
    });

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // Regression: constructing I18nService triggers translate.use(), whose HTTP
  // loader re-enters localeInterceptor. If that interceptor injects I18nService
  // eagerly the catalogue request dies with NG0200 and every screen renders raw
  // translation keys.
  it('loads the catalogue instead of dying on a circular dependency', () => {
    expect(() => TestBed.inject(I18nService)).not.toThrow();

    const request = http.expectOne('/i18n/en.json');
    request.flush({ auth: { login: { title: 'Sign in' } } });

    expect(TestBed.inject(TranslateService).instant('auth.login.title')).toBe('Sign in');
  });

  it('never attaches the bearer credential to a static asset request', () => {
    TestBed.inject(SessionStore).setCredential({
      token: 'secret',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    TestBed.inject(I18nService);

    const request = http.expectOne('/i18n/en.json');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});
