import { HttpRequest } from '@angular/common/http';

import { environment } from '../../../environments/environment';
import { isApiRequest } from './api-request';

const get = (url: string): HttpRequest<unknown> => new HttpRequest('GET', url);

describe('isApiRequest', () => {
  const base = environment.apiBaseUrl.replace(/\/$/, '');

  it('accepts relative calls to the configured API root', () => {
    expect(isApiRequest(get(`${base}/auth/login`))).toBe(true);
    expect(isApiRequest(get(base))).toBe(true);
  });

  it('rejects static assets served from the same origin', () => {
    // The translation catalogue must bypass the chain, or loading it deadlocks
    // on I18nService and the UI renders raw keys.
    expect(isApiRequest(get('/i18n/en.json'))).toBe(false);
    expect(isApiRequest(get('/favicon.ico'))).toBe(false);
  });

  it('rejects third-party origins so the bearer token cannot leak', () => {
    expect(isApiRequest(get('https://evil.example.com/api/tenant/v1/auth/login'))).toBe(false);
  });

  it('does not match a path that merely shares the root as a prefix', () => {
    expect(isApiRequest(get(`${base}-public/auth/login`))).toBe(false);
  });

  it('rejects a malformed URL rather than treating it as internal', () => {
    expect(isApiRequest(get('http://'))).toBe(false);
  });
});
