import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { ReviewStatus } from '@domain/enums/review-status';
import {
  canModerateReview,
  canPublishQuestion,
  canRespondToReview,
} from '@domain/models/review.model';
import { ReviewsApiService } from './reviews-api.service';
import { apiUrl } from '../../../../testing/api-url';
import { ratingStars } from '../pages/review-views';

describe('ReviewsApiService', () => {
  let service: ReviewsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReviewsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the review filters the model filter reads, and no tenant scope', () => {
    service
      .listReviews({
        status: ReviewStatus.PENDING,
        rating: 4,
        isVerifiedPurchase: 1,
        dateRange: ['2026-01-01', '2026-02-01'],
      })
      .subscribe();

    const request = expectOne('/reviews', 'GET');
    expect(request.request.params.get('status')).toBe(String(ReviewStatus.PENDING));
    expect(request.request.params.get('rating')).toBe('4');
    expect(request.request.params.get('isVerifiedPurchase')).toBe('1');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * The reason this spec exists. The verbs are not uniform: approve and reject
   * are PUT, respond is POST — and publish is PUT while answer is POST.
   */
  it('uses the verb each moderation route actually declares', () => {
    service.approveReview(5, 2).subscribe();
    expect(expectOne('/reviews/5/approve', 'PUT').request.body).toEqual({ expected_revision: 2 });

    service.rejectReview(5, { expected_revision: 2, reason: 'Off topic' }).subscribe();
    expect(expectOne('/reviews/5/reject', 'PUT').request.body).toEqual({
      expected_revision: 2,
      reason: 'Off topic',
    });

    service.respondToReview(5, { body: 'Thanks for the feedback.' }).subscribe();
    expectOne('/reviews/5/respond', 'POST');

    service.publishQuestion(9).subscribe();
    expectOne('/questions/9/publish', 'PUT');

    service.answerQuestion(9, { answer: 'Yes, it fits.' }).subscribe();
    expectOne('/questions/9/answer', 'POST');
  });

  /** Both verbs hit the same controller method, which answers the stored value. */
  it('reads and writes the one setting on the same path', () => {
    service.showSettings().subscribe();
    expectOne('/review-settings', 'GET').flush(envelope({ review_auto_approve: false }));

    service.updateSettings({ review_auto_approve: true }).subscribe();
    const write = expectOne('/review-settings', 'PUT');
    expect(write.request.body).toEqual({ review_auto_approve: true });
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('review moderation rules', () => {
  /** Approving an approved review says nothing, so it is not offered. */
  it('offers moderation only while a review is pending', () => {
    expect(canModerateReview(ReviewStatus.PENDING)).toBe(true);
    expect(canModerateReview(ReviewStatus.APPROVED)).toBe(false);
    expect(canModerateReview(ReviewStatus.REJECTED)).toBe(false);
    expect(canModerateReview(null)).toBe(false);
  });

  /** Replying is always available on a review the store can see. */
  it('allows a reply whatever the moderation state', () => {
    expect(canRespondToReview(ReviewStatus.APPROVED)).toBe(true);
    expect(canRespondToReview(ReviewStatus.REJECTED)).toBe(true);
    expect(canRespondToReview(null)).toBe(false);
  });

  it('publishes only a pending question', () => {
    expect(canPublishQuestion(ProductQuestionStatus.PENDING)).toBe(true);
    expect(canPublishQuestion(ProductQuestionStatus.PUBLISHED)).toBe(false);
  });

  /** A rating reads faster as stars, and is clamped to the 1–5 range. */
  it('renders a rating as five stars', () => {
    expect(ratingStars(5)).toBe('★★★★★');
    expect(ratingStars(3)).toBe('★★★☆☆');
    expect(ratingStars(0)).toBe('☆☆☆☆☆');
    expect(ratingStars(9)).toBe('★★★★★');
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
}
