/**
 * Production default: the API is served from the same origin as the built
 * application, so a relative root avoids CORS entirely. The development
 * override lives in `environment.development.ts`.
 *
 * This application is the client for the Laravel `tenant-api` guard only.
 */
export const environment = {
  apiBaseUrl: '/api/tenant/v1',
  /** Store code for a dedicated deployment. Use null for a shared dashboard. */
  tenantCode: 'TEN001' as string | null,
  devTools: false as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   * Inject it at build time; never commit a key to this file. While it is
   * empty the picker falls back to plain latitude/longitude number inputs.
   */
  googleMapsApiKey: '' as string,
} as const;
