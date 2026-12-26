import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  CouponBatch,
  CouponBatchPayload,
  CouponDetail,
  CouponListItem,
  CouponPayload,
  CouponRedemption,
} from '@domain/models/coupon.model';
import { CouponPageQuery, CouponRedemptionPageQuery } from '../models/coupon-filters.model';
import {
  couponExportParams,
  couponListParams,
  couponRedemptionListParams,
} from './coupon-query.util';

export interface CouponWriteOptions {
  context?: HttpContext;
}

/**
 * Coupons, from `Modules/Coupon/routes/tenant-api.php`.
 *
 * ```
 * GET    coupons                      index
 * POST   coupons                      store
 * GET    coupons/export               export      (throttle:10,1 — streams a file)
 * GET    coupons/{id}                 show
 * PUT    coupons/{id}                 update
 * DELETE coupons/{id}                 destroy
 * GET    coupons/{id}/redemptions     redemptions
 * ```
 *
 * Three things this service exists to encode:
 *
 * - **`/export` is declared before `/{id}`** in the route file, deliberately,
 *   so the word is not captured as an id. It is also **throttled to 10 a
 *   minute**, which the export control surfaces as a cooldown rather than a
 *   generic failure.
 * - **Export is synchronous.** `handleExport(1000)` streams a
 *   `BinaryFileResponse`; there is no job to start, poll or download.
 * - **Deleting a redeemed coupon is a 422**, not a 500 and not a success. The
 *   controller refuses it explicitly so financial history is not orphaned.
 *
 * There is no `toggle-is-active` route: the active flag is an ordinary form
 * field here.
 */
@Injectable({ providedIn: 'root' })
export class CouponsApiService extends CrudApiService<CouponDetail, number, CouponListItem> {
  /** No toggle route — `is_active` is edited through the form. */
  override readonly toggleActive = undefined as never;
  /** Export streams synchronously; there is no job id anywhere in this module. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  /** No import route of any kind on this resource. */
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  /** No `list-dropdown` companion: a coupon is never picked from a list. */
  override readonly listDropdown = undefined as never;

  constructor() {
    super(inject(ApiClient), 'coupons');
  }

  listRecords(query: CouponPageQuery = {}): Observable<Paginated<CouponListItem> | undefined> {
    return this.list(couponListParams(query));
  }

  listBatches(page: number, perPage: number): Observable<Paginated<CouponBatch> | undefined> {
    return this.api.get<Paginated<CouponBatch>>('coupons/batches', {
      params: toQueryParams({ page, per_page: perPage }),
    });
  }

  createBatch(payload: CouponBatchPayload, options: CouponWriteOptions): Observable<CouponBatch | undefined> {
    return this.api.post<CouponBatch>('coupons/batches', payload, options);
  }

  exportBatch(id: number): Observable<Blob> {
    return this.api.getBlob('coupons/batches/' + id + '/export');
  }

  /** Loads `products` and `categories`, so only `show` carries the id arrays. */
  showRecord(id: number): Observable<CouponDetail | undefined> {
    return this.show(id);
  }

  createRecord(
    payload: CouponPayload,
    options: CouponWriteOptions = {},
  ): Observable<CouponDetail | undefined> {
    return this.api.post<CouponDetail>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: CouponPayload,
    options: CouponWriteOptions = {},
  ): Observable<CouponDetail | undefined> {
    return this.api.put<CouponDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * Streams the filtered set as a file.
   *
   * The export whitelist also accepts `expired`, which the index does not; no
   * screen sends it, because there is no control that could set it without
   * implying the list honours it too.
   */
  exportFile(query: CouponPageQuery = {}): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export`, {
      params: toQueryParams(couponExportParams(query)),
    });
  }

  /**
   * One coupon's redemptions — a nested route, not a filter on a flat index,
   * so this cannot be served by a shared related-list tab.
   */
  listRedemptions(
    couponId: number,
    query: CouponRedemptionPageQuery = {},
  ): Observable<Paginated<CouponRedemption> | undefined> {
    return this.api.get<Paginated<CouponRedemption>>(
      `${this.resourcePath}/${couponId}/redemptions`,
      { params: toQueryParams(couponRedemptionListParams(query)) },
    );
  }
}
