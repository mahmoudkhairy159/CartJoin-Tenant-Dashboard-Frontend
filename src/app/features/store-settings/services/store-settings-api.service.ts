import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  TenantSettings,
  TenantSettingsExport,
  TenantSettingsPayload,
} from '@domain/models/tenant-setting.model';

export interface StoreSettingsWriteOptions {
  context?: HttpContext;
}

/**
 * The acting store's settings — `Modules/Settings/routes/tenant-api.php`.
 *
 * Three routes, no `{id}`: the tenant is a JWT claim, so a cross-tenant read is
 * not rejected, it is unrepresentable.
 *
 * - **`GET /settings`** answers the self-describing map: every entry with its
 *   value, type, display name and `writable` flag.
 * - **`PUT /settings`** answers a **message**, not the settings, so a caller
 *   that wants the new state re-reads. It refuses an empty payload (422
 *   `empty-payload`) and refuses a non-writable key **by name** rather than
 *   dropping it.
 * - **`GET /settings/export`** answers JSON — `{version, exported_at,
 *   source_tenant_id, settings}` — not a file. There is no import counterpart
 *   on this guard.
 */
@Injectable({ providedIn: 'root' })
export class StoreSettingsApiService {
  private readonly api = inject(ApiClient);

  show(): Observable<TenantSettings | undefined> {
    return this.api.get<TenantSettings>('settings');
  }

  /** Resolves to `undefined` on success: the route answers a message only. */
  update(
    payload: TenantSettingsPayload,
    options: StoreSettingsWriteOptions = {},
  ): Observable<void> {
    return this.api.put<never>('settings', payload, options).pipe(map(() => undefined));
  }

  /**
   * The snapshot behind the export button. It is a bulk read rather than a
   * download, so the screen serialises it to a file itself.
   */
  export(): Observable<TenantSettingsExport | undefined> {
    return this.api.get<TenantSettingsExport>('settings/export');
  }
}
