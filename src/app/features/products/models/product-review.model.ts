import { ProductReviewAction, isProductReviewAction } from '@domain/enums/product-review-action';
import { ProductReviewActorType } from '@domain/enums/product-review-actor-type';
import { ProductStatus } from '@domain/enums/product-status';

export const productReviewActionKeys: Readonly<Record<ProductReviewAction, string>> = {
  [ProductReviewAction.SUBMITTED]: 'productReview.submitted',
  [ProductReviewAction.APPROVED]: 'productReview.approved',
  [ProductReviewAction.REJECTED]: 'productReview.rejected',
  [ProductReviewAction.INVALIDATED]: 'productReview.invalidated',
};
export function productReviewActionLabel(value: unknown): string {
  return isProductReviewAction(value) ? productReviewActionKeys[value] : 'productReview.noReceipt';
}

export interface ReviewContent {
  sku?: string | null;
  translations?: readonly { locale: string; name?: string; description?: string }[];
  variants?: readonly {
    id: number;
    sku?: string;
    is_active: number;
    attribute_value_ids: readonly number[];
  }[];
  categories?: readonly { category_id: number; is_primary: number }[];
  images?: readonly unknown[];
  [key: string]: unknown;
}
export interface ProductReviewEvent {
  id: number;
  action: ProductReviewAction;
  actor_type: ProductReviewActorType;
  actor_id?: number | null;
  actor_name?: string | null;
  from_status: ProductStatus;
  to_status: ProductStatus;
  result_revision: number;
  message: string;
  snapshot: ReviewContent;
  content_fingerprint: string;
  occurred_at: string;
}
export interface ProductReviewState {
  product_id: number;
  status: ProductStatus;
  revision: number;
  content_fingerprint: string;
  current_content: ReviewContent;
  submitted_content: ReviewContent | null;
  latest_event: ProductReviewEvent | null;
  can_submit: boolean;
  can_approve: boolean;
  can_reject: boolean;
  publication_errors: Record<string, string[]>;
  events: ProductReviewEvent[];
  history_before_id: number | null;
  receipt?: ProductReviewEvent;
  replayed?: boolean;
}
export interface ProductReviewCommand {
  idempotency_key: string;
  expected_revision: number;
  content_fingerprint: string;
  message: string;
}
export type ProductReviewDecision = 'publish' | 'reject' | 'submit-for-review';
