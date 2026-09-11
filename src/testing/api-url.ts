import { environment } from '../environments/environment';

/**
 * Builds a request URL the way `ApiClient` does, from the configured API root.
 *
 * Specs must not hardcode `/api/tenant/v1`: the development environment points
 * at an absolute cross-origin backend, so a literal prefix makes tests pass or
 * fail depending on which environment file the builder swapped in.
 */
export function apiUrl(path = ''): string {
  const base = environment.apiBaseUrl.replace(/\/$/, '');
  return path ? `${base}/${path.replace(/^\//, '')}` : base;
}
