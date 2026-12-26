import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Banner,
  BannerCreatePayload,
  BannerDestinationType,
  BannerUpdatePayload,
} from '@domain/models/banner.model';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { BannerListQuery } from '../models/banner-filters.model';
import { bannerListParams } from './banner-query.util';

/**
 * `Modules/Banner/routes/tenant-api.php` — CRUD + PATCH `toggle-is-active` on
 * the bare `/banners` path. Both `image` and `mobile_image` are optional
 * direct-multipart uploads; when either is present the whole payload goes as
 * FormData (update posts to `/{id}` with `_method=PUT` — the PHP `$_FILES`
 * spoof the shared `updateMultipart` applies).
 */
@Injectable({ providedIn: 'root' })
export class BannersApiService extends CrudApiService<Banner, number, Banner> {
  constructor() {
    super(inject(ApiClient), 'banners', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BannerListQuery = {}): Observable<Paginated<Banner> | undefined> {
    return this.list(bannerListParams(query));
  }

  destinationSource(type: BannerDestinationType): EntitySelectSource {
    const lookup = (query: { search?: string; id?: number }) =>
      this.api
        .get<{ id: number; label: string }[]>('banners/destinations', {
          params: toQueryParams({ type, ...query }),
        })
        .pipe(map((items) => (items ?? []).map((item) => ({ id: item.id, name: item.label }))));

    const source: EntitySelectSource = (query) =>
      lookup({ search: query.search }).pipe(
        map((items) => ({
          items,
          pagination: {
            current_page: 1,
            last_page: 1,
            total: items.length,
            per_page: 25,
            from: items.length ? 1 : null,
            to: items.length || null,
          },
        })),
      );
    source.resolve = (id) => lookup({ id }).pipe(map((items) => items[0]));
    return source;
  }

  createRecord(
    payload: BannerCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Banner | undefined> {
    return this.api.post<Banner>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: BannerUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Banner | undefined> {
    const requestBody = toRequestBody(payload);
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<Banner>(`${this.resourcePath}/${id}`, requestBody, options);
  }
}
