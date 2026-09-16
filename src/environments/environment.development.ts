/**
 * Development: the Angular dev server runs on :4200 while the Laravel backend
 * is served remotely, so the API is addressed absolutely and cross-origin. The
 * backend's `config/cors.php` allows this and permits the `Authorization` and
 * `Accept-Language` headers the interceptors add.
 *
 * Swapped in for `environment.ts` via `fileReplacements` in angular.json.
 */
export const environment = {
  apiBaseUrl: 'https://app-cart-join.mahmoud-khairy.com/api/tenant/v1',
  /**
   * The dev server runs on localhost and the API on a shared hostname, so
   * neither carries a tenant subdomain: without this, sign-in cannot resolve a
   * store and `POST /auth/login` answers 500. Point it at whichever tenant you
   * are testing against.
   *
   * `6` is TEN006 — the store the predefined admin in
   * `Modules/TenantAdmin/Database/Seeders/TenantAdminSeeder.php` belongs to,
   * assuming the seeders ran in order on a fresh database. Any other admin
   * needs its own store's id here, or sign-in answers 401 for a real account.
   */
  tenantId: 6 as number | null,
  devTools: true as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   *
   * Left blank on purpose - paste your own key here locally; this file is
   * tracked by git, so a key left here is published with the next commit.
   * While it is empty the picker falls back to plain latitude/longitude
   * number inputs, so the form still works.
   */
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
