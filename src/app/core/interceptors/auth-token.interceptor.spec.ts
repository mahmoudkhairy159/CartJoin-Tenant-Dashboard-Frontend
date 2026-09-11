import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { authTokenInterceptor } from './auth-token.interceptor';
import { SessionStore } from '@core/auth/session.store';
import { apiUrl } from '../../../testing/api-url';

describe('authTokenInterceptor', () => {
  let httpClient: HttpClient;
  let http: HttpTestingController;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpClient = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'secret',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
  });

  afterEach(() => http.verify());

  it('attaches bearer credentials to authenticated requests', () => {
    httpClient.get(apiUrl('/dashboard')).subscribe();
    const request = http.expectOne(apiUrl('/dashboard'));

    expect(request.request.headers.get('Authorization')).toBe('Bearer secret');
    request.flush({});
  });

  it('skips unauthenticated auth paths', () => {
    httpClient.post(apiUrl('/auth/login'), {}).subscribe();
    const request = http.expectOne(apiUrl('/auth/login'));

    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});
