import {
  ProductQuestionStatus,
  ProductQuestionStatusValues,
} from '@domain/enums/product-question-status';
import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * Both controllers forward `$request->query()`, so each `ModelFilter` is
 * reachable in full, with the filter methods' camelCase names as keys.
 *
 * Both filter classes also implement `tenantId`; the service scopes by the
 * JWT's tenant first, so it is deliberately absent here.
 *
 * Nothing is sortable — each list applies its own order.
 */
export interface ReviewFilters {
  search: string;
  status: ReviewStatus;
  productId: number;
  userId: number;
  rating: number;
  isVerifiedPurchase: 0 | 1;
  dateRange: readonly [string, string];
}

export const REVIEW_FILTER_SPEC: FilterSpec<ReviewFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(ReviewStatusValues),
  productId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  rating: positiveIntegerQueryValue,
  isVerifiedPurchase: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ReviewListQuery = ListQuery<ReviewFilters>;

export interface QuestionFilters {
  search: string;
  status: ProductQuestionStatus;
  productId: number;
  userId: number;
  dateRange: readonly [string, string];
}

export const QUESTION_FILTER_SPEC: FilterSpec<QuestionFilters> = {
  search: stringQueryValue,
  status: intEnumQueryValue(ProductQuestionStatusValues),
  productId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type QuestionListQuery = ListQuery<QuestionFilters>;
