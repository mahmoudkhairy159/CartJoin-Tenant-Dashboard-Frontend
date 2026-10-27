/**
 * Production default: the API is served from the same origin as the built
 * application, so a relative root avoids CORS entirely. The development
 * override lives in `environment.development.ts`.
 *
 * This application is the client for the Laravel `tenant-api` guard only.
 */
export const environment = {
  apiBaseUrl: '/api/tenant/v1',
  /**
   * Which store this deployment serves, for the five pre-token auth requests.
   *
   * Sign-in and password recovery run before a JWT exists, so the backend
   * resolves the tenant from an `X-Tenant-ID` header or from the request's
   * subdomain matched against `tenants.code`. Leave this `null` when the
   * dashboard is served at `<code>.example.com` — the hostname answers the
   * question and no header is sent. Set it to the numeric tenant id when the
   * dashboard is served from a shared hostname, or sign-in cannot resolve a
   * store at all.
   *
   * This deployment serves TEN001 from the shared `tenant-cart-join.*`
   * hostname: its subdomain cannot match any tenant code, so the header
   * is required or every pre-token auth request 500s (TenantNotResolvable).
   */
  tenantId: 1 as number | null,
  devTools: false as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   * Inject it at build time; never commit a key to this file. While it is
   * empty the picker falls back to plain latitude/longitude number inputs.
   */
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
