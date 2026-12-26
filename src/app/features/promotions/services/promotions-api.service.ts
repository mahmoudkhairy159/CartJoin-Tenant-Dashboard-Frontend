import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Promotion, PromotionPayload } from '@domain/models/promotion.model';
import { PromotionPageQuery } from '../models/promotion-filters.model';
import { promotionListParams } from './promotion-query.util';

export interface PromotionWriteOptions {
  context?: HttpContext;
}

/**
 * Promotions, from `Modules/Promotion/routes/tenant-api.php` — an
 * `apiResource` plus one lifecycle route.
 *
 * **Activation is the only way a promotion goes live.** Neither write request
 * accepts `status: ACTIVE`; `POST /promotions/{id}/activate` exists because it
 * runs the overlap check against other non-stackable promotions at the same
 * priority, and answers **422** with a `conflicting_promotion` when one is
 * found. Ending or cancelling, by contrast, is a plain update.
 *
 * Nothing here exports, imports, toggles or offers a dropdown.
 */
@Injectable({ providedIn: 'root' })
export class PromotionsApiService extends CrudApiService<Promotion> {
  /** `status` is an ordinary update field; there is no toggle route. */
  override readonly toggleActive = undefined as never;
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  override readonly listDropdown = undefined as never;

  constructor() {
    super(inject(ApiClient), 'promotions');
  }

  listRecords(query: PromotionPageQuery = {}): Observable<Paginated<Promotion> | undefined> {
    return this.list(promotionListParams(query));
  }

  showRecord(id: number): Observable<Promotion | undefined> {
    return this.show(id);
  }

  createRecord(
    payload: PromotionPayload,
    options: PromotionWriteOptions = {},
  ): Observable<Promotion | undefined> {
    return this.api.post<Promotion>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: PromotionPayload,
    options: PromotionWriteOptions = {},
  ): Observable<Promotion | undefined> {
    return this.api.put<Promotion>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * Takes a draft live, after the overlap check.
   *
   * Gated by `promotions.update`, not by a key of its own. Answers with the
   * promotion (rules and rewards loaded), or 422 — either because it is not a
   * draft, or because an active non-stackable promotion at the same priority
   * already covers the window.
   */
  activate(id: number, options: PromotionWriteOptions = {}): Observable<Promotion | undefined> {
    return this.api.post<Promotion>(`${this.resourcePath}/${id}/activate`, undefined, options);
  }
}
