import { HttpRequest } from '@angular/common/http';

import { environment } from '../../../environments/environment';

const FALLBACK_ORIGIN = 'https://app-cart-join.mahmoud-khairy.com';

/**
 * The configured API root, resolved to an absolute URL so a relative
 * (`/api/tenant/v1`) and an absolute (`https://host/api/tenant/v1`)
 * configuration are compared the same way. `URL` also normalises the default
 * port, so `http://localhost:80` and `http://localhost` match.
 */
const API_ROOT = toAbsolute(environment.apiBaseUrl.replace(/\/$/, ''));

/**
 * True only for calls to this application's own admin API.
 *
 * Every interceptor is gated on this. Two things go wrong otherwise:
 *
 * 1. The translation catalogue is fetched over `HttpClient` from `/i18n/*.json`.
 *    Running the locale interceptor on that request makes it inject
 *    `I18nService` while `I18nService` is still constructing it — a circular
 *    dependency that kills the catalogue load and leaves the whole UI rendering
 *    raw translation keys.
 * 2. `Authorization` would be stamped onto any absolute URL the API client is
 *    handed, leaking the admin bearer token to third-party origins.
 *
 * Note this deliberately compares against the *configured API origin*, not the
 * page origin: in development the API is served from a different port than the
 * dev server, and a page-origin check would silently strip the credential from
 * every request.
 */
export function isApiRequest(request: HttpRequest<unknown>): boolean {
  const target = toAbsolute(request.url);

  if (!target || !API_ROOT || target.origin !== API_ROOT.origin) {
    return false;
  }

  return (
    target.pathname === API_ROOT.pathname || target.pathname.startsWith(`${API_ROOT.pathname}/`)
  );
}

function toAbsolute(url: string): URL | null {
  const base = typeof location === 'undefined' ? FALLBACK_ORIGIN : location.origin;

  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}
