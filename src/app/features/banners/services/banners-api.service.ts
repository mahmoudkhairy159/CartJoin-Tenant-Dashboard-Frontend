import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Banner, BannerCreatePayload, BannerUpdatePayload } from '@domain/models/banner.model';
import { BannerListQuery } from '../models/banner-filters.model';
import { bannerListParams } from './banner-query.util';

/**
 * `Modules/Banner/routes/admin-api.php` — CRUD + PATCH `toggle-is-active` on
 * the bare `/banners` path. Both `image` and `mobile_image` are optional
 * direct-multipart uploads; when either is present the whole payload goes as
 * FormData (update posts to `/{id}` with `_method=PUT` — the PHP `$_FILES`
 * spoof the shared `updateMultipart` applies).
 */
@Injectable({ providedIn: 'root' })
export class BannersApiService extends CrudApiService<Banner, number, Banner> {
  constructor(api: ApiClient) {
    super(api, 'banners', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BannerListQuery = {}): Observable<Paginated<Banner> | undefined> {
    return this.list(bannerListParams(query));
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
