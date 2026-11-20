import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  GiftCard,
  GiftCardAdjustPayload,
  GiftCardIssuePayload,
  GiftCardLiabilityRow,
  GiftCardPolicy,
  GiftCardPolicyPayload,
  GiftCardStaffApproval,
  GiftCardStaffWriteResult,
  GiftCardPolicyType,
} from '@domain/models/gift-card.model';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { withRequestedPageSize } from '@shared/utils/list-query';
import { GiftCardPageQuery } from '../models/gift-card-filters.model';
import { GIFT_CARD_PAGE_SIZE, giftCardListParams } from './gift-card-query.util';

export interface GiftCardWriteOptions {
  context?: HttpContext;
}

/**
 * Gift cards and their policies, from
 * `Modules/GiftCard/routes/tenant-api.php`.
 *
 * ```
 * GET    gift-cards                        index
 * POST   gift-cards                        store    (issues a COMPENSATORY card)
 * GET    gift-cards/{publicId}             show     (UUID)
 * POST   gift-cards/{publicId}/suspend     suspend
 * POST   gift-cards/{publicId}/cancel      cancel
 * POST   gift-cards/{publicId}/adjustments adjust
 * GET    gift-card-policies/{type}         show     (purchased | compensatory)
 * PUT    gift-card-policies/{type}         update
 * GET    gift-card-liability               liability
 * POST   gift-card-exports                 export   (202 + job id)
 * ```
 *
 * Four contract facts this service exists to encode:
 *
 * - **Cards are keyed by a UUID**, never a numeric id.
 * - **The index's pagination block omits `per_page`.** It answers
 *   `{items, pagination: {current_page, last_page, total}}`, so `ApiClient`
 *   falls back to the row count — which is short on the last page and would
 *   make the pager's size selector jump. `withRequestedPageSize` restores what
 *   was actually asked for.
 * - **Issue and adjust both require an `idempotency_key`.** Both move money,
 *   so one is generated when the caller does not supply one.
 * - **An adjustment amount is signed** (`not_in:0,0.00`) — negative claws
 *   credit back. It is the one amount on this surface that may lead with `-`.
 *
 * ⚠️ **The export dispatches a real job that nothing here can collect.**
 * `POST /gift-card-exports` answers `202 {export_id}` and queues
 * `ExportGiftCardsJob`, but there is **no status and no download route** to
 * follow that id with — the same gap the invoice export has. The screen says
 * so plainly rather than pretending a file is on its way.
 */
@Injectable({ providedIn: 'root' })
export class GiftCardsApiService {
  private readonly api = inject(ApiClient);

  private readonly cardsPath = 'gift-cards';
  private readonly policiesPath = 'gift-card-policies';

  // ------------------------------------------------------------------
  // Cards
  // ------------------------------------------------------------------

  listRecords(query: GiftCardPageQuery = {}): Observable<Paginated<GiftCard> | undefined> {
    const perPage = query.per_page ?? GIFT_CARD_PAGE_SIZE;

    return this.api
      .get<Paginated<GiftCard>>(this.cardsPath, {
        params: toQueryParams(giftCardListParams(query)),
      })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }

  /** `publicId` is a UUID — the route is `whereUuid`-constrained. */
  showRecord(publicId: string): Observable<GiftCard | undefined> {
    return this.api.get<GiftCard>(`${this.cardsPath}/${publicId}`);
  }

  /**
   * Issues a **compensatory** card. A purchased card is created by checkout;
   * this route calls `issueCompensatory` and nothing else.
   */
  issue(
    payload: GiftCardIssuePayload,
    options: GiftCardWriteOptions = {},
  ): Observable<GiftCardStaffWriteResult | undefined> {
    return this.api.post<GiftCardStaffWriteResult>(
      this.cardsPath,
      // Spread first so an explicitly-supplied key is not clobbered by the
      // generated one.
      { ...payload, idempotency_key: payload.idempotency_key ?? newIdempotencyKey() },
      options,
    );
  }

  suspend(publicId: string, reason: string): Observable<GiftCard | undefined> {
    return this.api.post<GiftCard>(`${this.cardsPath}/${publicId}/suspend`, { reason });
  }

  resume(publicId: string, reason: string): Observable<GiftCard | undefined> {
    return this.api.post<GiftCard>(`${this.cardsPath}/${publicId}/resume`, { reason });
  }

  cancel(publicId: string, reason: string): Observable<GiftCardStaffWriteResult | undefined> {
    return this.api.post<GiftCardStaffWriteResult>(`${this.cardsPath}/${publicId}/cancel`, { reason });
  }

  approvals(page: number, perPage: number): Observable<Paginated<GiftCardStaffApproval> | undefined> {
    return this.api.get<Paginated<GiftCardStaffApproval>>('gift-card-approvals', {
      params: toQueryParams({ page, per_page: perPage }),
    }).pipe(map((result) => withRequestedPageSize(result, perPage)));
  }

  review(publicId: string, decision: 'approve' | 'reject', reason: string): Observable<GiftCardStaffApproval | undefined> {
    return this.api.post<GiftCardStaffApproval>(`gift-card-approvals/${publicId}/${decision}`, { reason });
  }

  /**
   * Moves the balance. The amount is **signed**: negative claws credit back,
   * and zero is refused by the request rules.
   */
  adjust(
    publicId: string,
    payload: GiftCardAdjustPayload,
    options: GiftCardWriteOptions = {},
  ): Observable<GiftCardStaffWriteResult | undefined> {
    return this.api.post<GiftCardStaffWriteResult>(
      `${this.cardsPath}/${publicId}/adjustments`,
      { ...payload, idempotency_key: payload.idempotency_key ?? newIdempotencyKey() },
      options,
    );
  }

  // ------------------------------------------------------------------
  // Liability and export
  // ------------------------------------------------------------------

  /** One row per currency; the route answers a bare array, not a page. */
  liability(): Observable<readonly GiftCardLiabilityRow[]> {
    return this.api
      .get<GiftCardLiabilityRow[]>('gift-card-liability')
      .pipe(map((rows) => rows ?? []));
  }

  /**
   * Queues an export and answers `{ export_id }`.
   *
   * Left callable rather than throwing, because the job does real work and a
   * store may collect the output elsewhere — but there is no route on this
   * guard to poll it or download the file.
   */
  startExport(options: GiftCardWriteOptions = {}): Observable<{ export_id: string } | undefined> {
    return this.api.post<{ export_id: string }>('gift-card-exports', undefined, options);
  }

  // ------------------------------------------------------------------
  // Policies — two documents, addressed by card type
  // ------------------------------------------------------------------

  /**
   * The route is `whereIn('type', ['purchased', 'compensatory'])`, so the path
   * segment is the **enum's key**, not its backing integer.
   *
   * A store with no policy row for that type gets a **404** — the controller
   * aborts rather than returning a default, so the editor treats "not found"
   * as "not configured yet" rather than as a missing page.
   */
  showPolicy(type: GiftCardPolicyType): Observable<GiftCardPolicy | undefined> {
    return this.api.get<GiftCardPolicy>(`${this.policiesPath}/${type}`);
  }

  updatePolicy(
    type: GiftCardPolicyType,
    payload: GiftCardPolicyPayload,
    options: GiftCardWriteOptions = {},
  ): Observable<GiftCardPolicy | undefined> {
    return this.api.put<GiftCardPolicy>(`${this.policiesPath}/${type}`, payload, options);
  }
}
