import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  HomeConfig,
  HomeConfigPayload,
  StorefrontSettings,
  StorefrontSettingsPayload,
} from '@domain/models/storefront.model';

import { StorefrontDesign, StorefrontDesignWorkspace } from '../storefront-design.model';

export interface StorefrontWriteOptions {
  context?: HttpContext;
}

/**
 * The acting store's storefront, from `Modules/Storefront/routes/tenant-api.php`.
 *
 * Both resources are **singletons** with no id in the path — the tenant comes
 * from the JWT inside each controller action — so there is no list, no create
 * and no delete.
 *
 * The home-config routes wrap their payload in `{home_config: …}` both ways,
 * which is unwrapped here rather than in the component.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontApiService {
  private readonly api = inject(ApiClient);

  showSettings(): Observable<StorefrontSettings | undefined> {
    return this.api.get<StorefrontSettings>('storefront/settings');
  }

  updateSettings(
    payload: StorefrontSettingsPayload,
    options: StorefrontWriteOptions = {},
  ): Observable<StorefrontSettings | undefined> {
    return this.api.put<StorefrontSettings>('storefront/settings', payload, options);
  }

  showDesign(): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.get<StorefrontDesignWorkspace>('storefront/design');
  }

  updateDesign(
    revision: number,
    design: StorefrontDesign,
    options: StorefrontWriteOptions = {},
  ): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.put<StorefrontDesignWorkspace>(
      'storefront/design',
      { revision, design },
      options,
    );
  }

  publishDesign(
    revision: number,
    options: StorefrontWriteOptions = {},
  ): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.post<StorefrontDesignWorkspace>(
      'storefront/design/publish',
      { revision },
      options,
    );
  }

  resetDesign(
    revision: number,
    options: StorefrontWriteOptions = {},
  ): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.post<StorefrontDesignWorkspace>(
      'storefront/design/reset',
      { revision },
      options,
    );
  }

  /** Answers `{home_config}`; the wrapper is unwrapped here. */
  showHomeConfig(): Observable<HomeConfig | undefined> {
    return this.api
      .get<{ home_config?: HomeConfig | null }>('storefront/home-config')
      .pipe(map((response) => response?.home_config ?? undefined));
  }

  homeCategories(query: {
    search?: string;
    page?: number;
    per_page: number;
  }): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('storefront/home-config/categories', {
      params: toQueryParams(query),
    });
  }

  /** `home_config` is `required` on this route, unlike on the settings one. */
  updateHomeConfig(
    payload: HomeConfigPayload,
    options: StorefrontWriteOptions = {},
  ): Observable<HomeConfig | undefined> {
    return this.api
      .put<{ home_config?: HomeConfig | null }>('storefront/home-config', payload, options)
      .pipe(map((response) => response?.home_config ?? undefined));
  }
}
