import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SETTINGS_REVISION, settingsWriteOptions } from '@core/api/settings-revision';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  HomeConfig,
  HomeConfigPayload,
  HomeLayoutPreview,
  HomeLayoutWorkspace,
  StorefrontSettings,
  StorefrontSettingsPayload,
} from '@domain/models/storefront.model';

import { DesignLocale, StorefrontDesign, StorefrontDesignWorkspace, StorefrontPublication } from '../storefront-design.model';

export interface StorefrontWriteOptions {
  context?: HttpContext;
  revision?: string | null;
  onRevision?: (revision: string | null) => void;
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

  showSettings(onRevision?: (revision: string | null) => void): Observable<StorefrontSettings | undefined> {
    return this.api.requestWithResponse<StorefrontSettings>('GET', 'storefront/settings')
      .pipe(map(({ data, headers }) => {
        onRevision?.(headers.get(SETTINGS_REVISION));
        return data;
      }));
  }

  updateSettings(
    payload: StorefrontSettingsPayload,
    options: StorefrontWriteOptions = {},
  ): Observable<StorefrontSettings | undefined> {
    return this.api.requestWithResponse<StorefrontSettings>('PUT', 'storefront/settings', {
      ...settingsWriteOptions(options.revision ?? null, options.context),
      body: payload,
    }).pipe(map(({ data, headers }) => {
      options.onRevision?.(headers.get(SETTINGS_REVISION));
      return data;
    }));
  }

  showDesign(): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.get<StorefrontDesignWorkspace>('storefront/design');
  }

  uploadDesignAsset(asset: 'logo_url' | 'favicon_url' | 'share_image_url', file: File): Observable<{ url: string } | undefined> {
    const body = new FormData();
    body.append('asset', asset);
    body.append('file', file);
    return this.api.post<{ url: string }>('storefront/design/assets', body);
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

  showHomeEditor(): Observable<HomeLayoutWorkspace | undefined> {
    return this.api.get<HomeLayoutWorkspace>('storefront/home-config/editor');
  }

  saveHomeDraft(
    revision: number, home: HomeConfigPayload, options: StorefrontWriteOptions = {},
  ): Observable<HomeLayoutWorkspace | undefined> {
    return this.api.put<HomeLayoutWorkspace>('storefront/home-config/draft', { revision, ...home }, options);
  }

  previewHome(revision: number, locale: DesignLocale): Observable<HomeLayoutPreview | undefined> {
    return this.api.get<HomeLayoutPreview>('storefront/home-config/preview', {
      params: { revision }, headers: { 'Accept-Language': locale },
    });
  }

  publishHome(revision: number, options: StorefrontWriteOptions = {}): Observable<HomeLayoutWorkspace | undefined> {
    return this.api.post<HomeLayoutWorkspace>('storefront/home-config/publish', { revision }, options);
  }

  previousPublications(area: 'design' | 'home-config'): Observable<readonly StorefrontPublication[] | undefined> {
    return this.api.get<readonly StorefrontPublication[]>(`storefront/${area}/revisions`);
  }

  restoreDesign(revision: number, id: number, options: StorefrontWriteOptions = {}): Observable<StorefrontDesignWorkspace | undefined> {
    return this.api.post<StorefrontDesignWorkspace>(`storefront/design/revisions/${id}/restore`, { revision }, options);
  }

  restoreHome(revision: number, id: number, options: StorefrontWriteOptions = {}): Observable<HomeLayoutWorkspace | undefined> {
    return this.api.post<HomeLayoutWorkspace>(`storefront/home-config/revisions/${id}/restore`, { revision }, options);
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
