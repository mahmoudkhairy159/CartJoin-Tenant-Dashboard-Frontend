import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { SETTINGS_REVISION, settingsWriteOptions } from '@core/api/settings-revision';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { EntitySelectQuery } from '@shared/components/entity-select/entity-select.component';
import {
  TenantSettings,
  TenantSettingsExport,
  TenantSettingsPayload,
} from '@domain/models/tenant-setting.model';

export interface StoreSettingsWriteOptions {
  context?: HttpContext;
  revision?: string | null;
}

/**
 * The acting store's settings — `Modules/Settings/routes/tenant-api.php`.
 *
 * No `{id}` route: the tenant is a JWT claim, so a cross-tenant read is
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
  private readonly cache = inject(ReferenceDataCache);

  show(onRevision?: (revision: string | null) => void): Observable<TenantSettings | undefined> {
    return this.cache.read('configuration', { path: 'settings' }, () =>
      this.api.requestWithResponse<TenantSettings>('GET', 'settings'),
    ).pipe(
      map(({ data, headers }) => {
        onRevision?.(headers.get(SETTINGS_REVISION));
        return data;
      }),
    );
  }

  invalidate(): void {
    this.cache.invalidate('configuration', { path: 'settings' });
  }

  currencyOptions(query: EntitySelectQuery): Observable<Paginated<DropdownOption> | undefined> {
    const fetch = () => this.api.get<Paginated<DropdownOption>>('settings/currencies', {
      params: toQueryParams({ search: query.search, per_page: query.per_page }),
    });
    return query.search ? fetch() : this.cache.read('currencies', { ...query, path: 'settings/currencies' }, fetch);
  }

  /** Resolves to `undefined` on success: the route answers a message only. */
  update(
    payload: TenantSettingsPayload,
    options: StoreSettingsWriteOptions = {},
  ): Observable<void> {
    return this.api.put<never>('settings', payload, settingsWriteOptions(options.revision ?? null, options.context)).pipe(
      tap(() => this.invalidate()),
      map(() => undefined),
    );
  }

  /**
   * The snapshot behind the export button. It is a bulk read rather than a
   * download, so the screen serialises it to a file itself.
   */
  export(): Observable<TenantSettingsExport | undefined> {
    return this.api.get<TenantSettingsExport>('settings/export');
  }
}
