import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  ProductQuestion,
  QuestionAnswerPayload,
  Review,
  ReviewRejectPayload,
  ReviewReport,
  ReviewRespondPayload,
  ReviewSettings,
  ReviewSettingsPayload,
} from '@domain/models/review.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import { QuestionListQuery, ReviewListQuery } from '../models/review-filters.model';

export interface ReviewWriteOptions {
  context?: HttpContext;
}

/** What `respond` and `answerQuestion` answer — the new row's id, nothing more. */
export interface CreatedIdResponse {
  id: number;
}

/**
 * Review and Q&A moderation, from `Modules/Review/routes/tenant-api.php`.
 *
 * Two things this service exists to absorb:
 *
 * - **Approve and reject are `PUT`, respond and answer are `POST`.** The verbs
 *   are not uniform across the module, and `publishQuestion` is a `PUT` while
 *   `answerQuestion` is a `POST`.
 * - **Replying answers only `{id}`**, so a caller that needs the review back
 *   re-reads it. That is deliberate here rather than hidden: the reply is a
 *   separate row, and the review's own fields did not change.
 */
@Injectable({ providedIn: 'root' })
export class ReviewsApiService {
  private readonly api = inject(ApiClient);

  // ------------------------------------------------------------------
  // Reviews
  // ------------------------------------------------------------------

  listReviews(query: ReviewListQuery = {}): Observable<Paginated<Review> | undefined> {
    return this.api.get<Paginated<Review>>('reviews', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        productId: query.productId,
        userId: query.userId,
        rating: query.rating,
        isVerifiedPurchase: query.isVerifiedPurchase,
        ...rangeQueryParams('dateRange', query.dateRange),
      }),
    });
  }

  /** The only route that loads `images` and `responses`. */
  showReview(id: number): Observable<Review | undefined> {
    return this.api.get<Review>(`reviews/${id}`);
  }

  approveReview(id: number, revision: number): Observable<Review | undefined> {
    return this.api.put<Review>(`reviews/${id}/approve`, { expected_revision: revision });
  }

  rejectReview(
    id: number,
    payload: ReviewRejectPayload,
    options: ReviewWriteOptions = {},
  ): Observable<Review | undefined> {
    return this.api.put<Review>(`reviews/${id}/reject`, payload, options);
  }

  listReports(page = 1): Observable<Paginated<ReviewReport> | undefined> {
    return this.api.get<Paginated<ReviewReport>>('review-reports', { params: { page } });
  }

  resolveReport(id: number): Observable<void | undefined> {
    return this.api.put<void>(`review-reports/${id}/resolve`, {});
  }

  /** `POST`, and it answers `{id}` rather than the review. */
  respondToReview(
    id: number,
    payload: ReviewRespondPayload,
    options: ReviewWriteOptions = {},
  ): Observable<CreatedIdResponse | undefined> {
    return this.api.post<CreatedIdResponse>(`reviews/${id}/respond`, payload, options);
  }

  // ------------------------------------------------------------------
  // Settings — one controller method behind both verbs
  // ------------------------------------------------------------------

  showSettings(): Observable<ReviewSettings | undefined> {
    return this.api.get<ReviewSettings>('review-settings');
  }

  /**
   * ⚠️ Same controller method as the read: it writes when the verb is `PUT`
   * and then answers the stored value either way, so the response cannot be
   * used to tell a save from a read.
   */
  updateSettings(
    payload: ReviewSettingsPayload,
    options: ReviewWriteOptions = {},
  ): Observable<ReviewSettings | undefined> {
    return this.api.put<ReviewSettings>('review-settings', payload, options);
  }

  // ------------------------------------------------------------------
  // Questions — gated by the review keys, not keys of their own
  // ------------------------------------------------------------------

  listQuestions(query: QuestionListQuery = {}): Observable<Paginated<ProductQuestion> | undefined> {
    return this.api.get<Paginated<ProductQuestion>>('questions', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        productId: query.productId,
        userId: query.userId,
        ...rangeQueryParams('dateRange', query.dateRange),
      }),
    });
  }

  showQuestion(id: number): Observable<ProductQuestion | undefined> {
    return this.api.get<ProductQuestion>(`questions/${id}`);
  }

  /** `PUT`, no body, and gated by `reviews.approve`. */
  publishQuestion(id: number): Observable<ProductQuestion | undefined> {
    return this.api.put<ProductQuestion>(`questions/${id}/publish`, undefined);
  }

  /** `POST`, answers `{id}`, and gated by `reviews.respond`. */
  answerQuestion(
    id: number,
    payload: QuestionAnswerPayload,
    options: ReviewWriteOptions = {},
  ): Observable<CreatedIdResponse | undefined> {
    return this.api.post<CreatedIdResponse>(`questions/${id}/answer`, payload, options);
  }
}
