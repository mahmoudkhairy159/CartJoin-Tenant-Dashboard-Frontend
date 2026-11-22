/**
 * Development: the Angular dev server runs on :4200 while the Laravel backend
 * is served remotely, so the API is addressed absolutely and cross-origin. The
 * backend's `config/cors.php` allows this and permits the `Authorization` and
 * `Accept-Language` headers the interceptors add.
 *
 * Swapped in for `environment.ts` via `fileReplacements` in angular.json.
 */
export const environment = {
  apiBaseUrl: 'http://localhost:8000/api/tenant/v1',
  /** Store code for a dedicated deployment. Use null to try shared sign-in locally. */
  tenantCode: 'TEN001' as string | null,
  devTools: true as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   *
   * Left blank on purpose - paste your own key here locally; this file is
   * tracked by git, so a key left here is published with the next commit.
   * While it is empty the picker falls back to plain latitude/longitude
   * number inputs, so the form still works.
   */
  googleMapsApiKey: '' as string,
} as const;
