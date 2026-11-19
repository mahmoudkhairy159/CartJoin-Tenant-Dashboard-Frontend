import { CouponRedemptionStatus } from '@domain/enums/coupon-redemption-status';
import { CouponType } from '@domain/enums/coupon-type';
import { TranslationMap } from '@shared/utils/translations';

/**
 * Coupons — `Modules/Coupon`.
 *
 * `CouponResource` is assembled from three parts: `baseFields()` and
 * `restrictionFields()` on `BaseCouponResource`, plus the tenant-only block.
 * Two consequences are easy to trip over:
 *
 * - **`product_ids` / `category_ids` exist only on `show`.** The controller
 *   eager-loads `products` and `categories` in `showWith()` and nothing in
 *   `indexWith()`, so on a list row the keys are *absent*, not empty. A form
 *   that reads them from a list row would silently clear a coupon's
 *   restrictions on save.
 * - **`redemptions_count` is the reverse**: `indexWithCount()` asks for it, so
 *   it rides on the list and not on `show`.
 *
 * `value`, `min_order_amount` and `max_discount_amount` are `decimal:2` and
 * stay **strings** end to end (hard rule 5). `is_stackable` and
 * `first_order_only` are cast to real booleans by the model; `is_active` is
 * not, and arrives as the raw `0 | 1` tinyint.
 */

export interface CouponTranslationFields {
  name: string | null;
  description: string | null;
}

export type CouponTranslations = TranslationMap<CouponTranslationFields>;

export interface CouponListItem {
  id: number;
  tenant_id: number;
  coupon_batch_id?: number | null;
  code: string;
  type: CouponType | null;
  /** Resolved in the request's locale by the backend enum. */
  type_label: string | null;
  value: string;
  min_order_amount: string | null;
  max_discount_amount: string | null;
  is_stackable: boolean;
  first_order_only: boolean;
  is_active: 0 | 1;
  usage_limit_global: number | null;
  usage_limit_per_user: number | null;
  used_count: number;
  starts_at: string | null;
  ends_at: string | null;
  /** The translation for the request's locale, flattened by the resource. */
  name: string | null;
  description: string | null;
  /** `withCount` on the index only. */
  redemptions_count?: number;
  created_at: string | null;
  updated_at: string | null;
  translations: CouponTranslations;
}

/**
 * `show` additionally eager-loads the restriction relations. The counts come
 * from `whenCounted`, which the tenant controller does not ask for, so in
 * practice only the id arrays arrive.
 */
export interface CouponDetail extends CouponListItem {
  product_ids?: readonly number[];
  category_ids?: readonly number[];
  restricted_products?: readonly { id: number; name: string | null }[];
  restricted_categories?: readonly { id: number; name: string | null }[];
  products_count?: number;
  categories_count?: number;
}

export interface CouponLocaleFields {
  en: { name: string; description: string | null };
  ar: { name: string; description: string | null };
}

/**
 * What the store and update requests accept.
 *
 * `is_active` is `required|in:0,1` on create and `sometimes` on update, so it
 * is always sent. `product_ids` and `category_ids` are `sometimes|array` and
 * **replace** the stored set, which is why the form only sends them once the
 * operator has touched the pickers.
 *
 * Every id in them is validated `tenantScopedExists`, so pinning a coupon to
 * another store's product is a 422 rather than a silent cross-tenant link.
 */
export interface CouponPayload extends Partial<CouponLocaleFields> {
  code?: string;
  type?: CouponType;
  value?: string;
  min_order_amount?: string | null;
  max_discount_amount?: string | null;
  usage_limit_global?: number | null;
  usage_limit_per_user?: number | null;
  is_active?: 0 | 1;
  is_stackable?: 0 | 1;
  first_order_only?: 0 | 1;
  starts_at?: string | null;
  ends_at?: string | null;
  product_ids?: readonly number[];
  category_ids?: readonly number[];
}

export interface CouponBatch {
  id: number;
  name: string;
  quantity: number;
  created_at: string;
}

export interface CouponBatchPayload extends Omit<
  CouponPayload, 'code' | 'usage_limit_global' | 'usage_limit_per_user'
> {
  batch_name: string;
  quantity: number;
  prefix: string | null;
  request_id: string;
}

/** `regex:/^[A-Za-z0-9_-]+$/`, `max:64` — mirrored so the 422 is avoidable. */
export const COUPON_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
export const COUPON_CODE_MAX_LENGTH = 64;

// ---------------------------------------------------------------------------
// Redemptions
// ---------------------------------------------------------------------------

/**
 * One use of a coupon, from `GET /coupons/{id}/redemptions`.
 *
 * A nested route rather than a filter on a flat index, so this list cannot be
 * reused through `RELATED_LIST_SCOPE` — the tab owns its own fetch.
 */
export interface CouponRedemption {
  id: number;
  coupon_id: number;
  tenant_id: number;
  user_id: number | null;
  order_id: number | null;
  invoice_id?: number | null;
  currency_code?: string | null;
  order_number?: string | null;
  user_name?: string | null;
  /** Decimal — a string end to end. */
  discount_amount: string;
  shipping_discount_amount?: string | null;
  status: CouponRedemptionStatus | null;
  status_label: string | null;
  created_at: string | null;
  confirmed_at?: string | null;
  released_at?: string | null;
}

/**
 * A coupon that has been redeemed cannot be deleted: the controller answers
 * **422**, not 500, because removing it would orphan financial history.
 *
 * This is a hint for the confirmation copy, not a guard — `redemptions_count`
 * is only present on a list row, and the server is the authority either way.
 */
export function hasRedemptions(coupon: Pick<CouponListItem, 'redemptions_count'>): boolean {
  return (coupon.redemptions_count ?? 0) > 0;
}
