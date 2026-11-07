import { I18nService } from '@core/i18n/i18n.service';
import {
  ProductQuestionStatus,
  ProductQuestionStatusValues,
} from '@domain/enums/product-question-status';
import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import { REVIEW_RATING_MAX, ProductQuestion, Review } from '@domain/models/review.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/** Columns and labels for the review and Q&A screens. */

function labelMap(
  i18n: I18nService,
  values: readonly number[],
  prefix: string,
): Record<string | number, string> {
  return Object.fromEntries(values.map((value) => [value, i18n.instant(`${prefix}.${value}`)]));
}

export const reviewStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, ReviewStatusValues, 'reviews.statuses');

export const questionStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, ProductQuestionStatusValues, 'reviews.questionStatuses');

/** `PENDING` is the one waiting on a human, so it is the one that prompts. */
export function reviewStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [ReviewStatus.APPROVED],
    pending: [ReviewStatus.PENDING],
    negative: [ReviewStatus.REJECTED],
    inactive: [ReviewStatus.HIDDEN],
  });
}

export function questionStatusVariant(status: number | null): StatusChipVariant {
  return statusTone(status, {
    positive: [ProductQuestionStatus.PUBLISHED],
    pending: [ProductQuestionStatus.PENDING],
    inactive: [ProductQuestionStatus.HIDDEN],
  });
}

/** `★★★★☆` — a rating reads faster as stars than as a number out of five. */
export function ratingStars(rating: number): string {
  const filled = Math.max(0, Math.min(REVIEW_RATING_MAX, Math.round(rating)));
  return '★'.repeat(filled) + '☆'.repeat(REVIEW_RATING_MAX - filled);
}

export function reviewColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Review>[] {
  const dash = i18n.instant('reviews.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'review' as const, id: row.id }),
    },
    { key: 'rating', header: i18n.instant('reviews.columns.rating') },
    {
      key: 'title',
      header: i18n.instant('reviews.columns.review'),
      cell: (row) => row.title || row.body || dash,
    },
    {
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      key: 'product_id',
      header: i18n.instant('reviews.columns.product'),
      cell: (row) => (row.product_name || `${i18n.instant('relationships.product')} #${row.product_id}`),
    },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'user_id',
      header: i18n.instant('reviews.columns.customer'),
      cell: (row) => (row.user_name || `${i18n.instant('relationships.customer')} #${row.user_id}`),
    },
    { key: 'status', header: i18n.instant('reviews.columns.status') },
    {
      key: 'is_verified_purchase',
      header: i18n.instant('reviews.columns.verified'),
    },
    {
      key: 'created_at',
      header: i18n.instant('reviews.columns.submittedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function questionColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<ProductQuestion>[] {
  const dash = i18n.instant('reviews.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'question' as const, id: row.id }),
    },
    {
      key: 'question',
      header: i18n.instant('reviews.questions.columns.question'),
      cell: (row) => row.question || dash,
    },
    {
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      key: 'product_id',
      header: i18n.instant('reviews.columns.product'),
      cell: (row) => (row.product_name || `${i18n.instant('relationships.product')} #${row.product_id}`),
    },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'user_id',
      header: i18n.instant('reviews.columns.customer'),
      cell: (row) => (row.user_name || `${i18n.instant('relationships.customer')} #${row.user_id}`),
    },
    { key: 'status', header: i18n.instant('reviews.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('reviews.columns.submittedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function reviewFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('reviews.filters.status'),
      options: ReviewStatusValues.map((value) => ({
        label: i18n.instant(`reviews.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'rating',
      label: i18n.instant('reviews.filters.rating'),
      options: [5, 4, 3, 2, 1].map((value) => ({ label: ratingStars(value), value })),
    },
    {
      key: 'isVerifiedPurchase',
      label: i18n.instant('reviews.filters.verified'),
      options: [
        { label: i18n.instant('reviews.filters.verifiedOnly'), value: 1 },
        { label: i18n.instant('reviews.filters.unverifiedOnly'), value: 0 },
      ],
    },
  ];
}

export function questionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('reviews.filters.status'),
      options: ProductQuestionStatusValues.map((value) => ({
        label: i18n.instant(`reviews.questionStatuses.${value}`),
        value,
      })),
    },
  ];
}
