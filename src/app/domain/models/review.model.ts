import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { ReviewStatus } from '@domain/enums/review-status';

/**
 * Reviews and Q&A — `Modules/Review`.
 *
 * Customer reviews and product questions, moderated by the store.
 *
 * Three contract facts shape the client:
 *
 * - ⚠️ **The tenant surface reuses the customer-facing resources**
 *   (`Http/Resources/User/Review/*`). There is no tenant-specific resource, so
 *   the moderation screens see exactly what a shopper sees — **no rejection
 *   reason, no moderator, no moderated-at**. The reason is required when
 *   rejecting and can never be read back.
 * - **Questions have no permission keys of their own.** Reading them is
 *   `reviews.show`, publishing is `reviews.approve`, answering is
 *   `reviews.respond` — the review keys, reused.
 * - **Responding and answering answer only `{id}`**, not the updated record,
 *   so the screen re-reads to show the new reply.
 */

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export interface ReviewImage {
  id: number;
  url?: string | null;
  path?: string | null;
  [key: string]: unknown;
}

/** Prefer the API's media URL, with compatibility for old records storing a full URL. */
export function reviewImageUrl(image: ReviewImage): string | null {
  return image.url || (image.path && /^https?:\/\//i.test(image.path) ? image.path : null);
}

export interface ReviewResponse {
  id: number;
  body?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface Review {
  id: number;
  product_id: number;
  user_id: number;
  product_name?: string | null;
  user_name?: string | null;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus | number | null;
  status_label: string | null;
  is_verified_purchase: boolean;
  helpful_count: number;
  /** Loaded on the detail route only. */
  images?: readonly ReviewImage[];
  responses?: readonly ReviewResponse[];
  created_at: string | null;
  updated_at: string | null;
}

/** `RejectReviewRequest` — required, and **never returned by any route**. */
export interface ReviewRejectPayload {
  reason: string;
}

/** `RespondRequest`. The store replies as itself; there is no vendor scope here. */
export interface ReviewRespondPayload {
  body: string;
}

export const REVIEW_REASON_MAX_LENGTH = 1000;
export const REVIEW_BODY_MAX_LENGTH = 3000;
export const REVIEW_RATING_MIN = 1;
export const REVIEW_RATING_MAX = 5;

/**
 * Moderation is only meaningful while a review is pending.
 *
 * `ReviewModerationService` does not refuse a repeat, but offering "approve"
 * on an already-approved review says nothing, so the controls appear for
 * `PENDING` only. A `HIDDEN` review was hidden elsewhere and is not something
 * this surface can act on.
 */
export function canModerateReview(status: number | null): boolean {
  return status === ReviewStatus.PENDING;
}

/** The store can reply to any review it can see, moderated or not. */
export function canRespondToReview(status: number | null): boolean {
  return status !== null;
}

// ---------------------------------------------------------------------------
// Review settings
// ---------------------------------------------------------------------------

/**
 * The single review setting, from `tenant_settings`.
 *
 * ⚠️ **`GET` and `PUT /review-settings` are the same controller method.** It
 * branches on `$request->isMethod('PUT')`, writes, and then answers the stored
 * value either way — so a save and a read are indistinguishable in the
 * response, and both need `review_settings.manage`.
 */
export interface ReviewSettings {
  review_auto_approve: boolean;
}

export interface ReviewSettingsPayload {
  review_auto_approve: boolean;
}

// ---------------------------------------------------------------------------
// Product questions
// ---------------------------------------------------------------------------

export interface ProductAnswer {
  id: number;
  answer?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface ProductQuestion {
  id: number;
  product_id: number;
  user_id: number;
  product_name?: string | null;
  user_name?: string | null;
  question: string | null;
  status: ProductQuestionStatus | number | null;
  status_label: string | null;
  /** Loaded on the detail route only. */
  answers?: readonly ProductAnswer[];
  created_at: string | null;
  updated_at: string | null;
}

/** `AnswerQuestionRequest`. */
export interface QuestionAnswerPayload {
  answer: string;
}

export const QUESTION_ANSWER_MAX_LENGTH = 3000;

/** Publishing is what moves a question onto the storefront. */
export function canPublishQuestion(status: number | null): boolean {
  return status === ProductQuestionStatus.PENDING;
}
