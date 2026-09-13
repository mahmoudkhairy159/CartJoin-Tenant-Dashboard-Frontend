import {
  CouponRedemptionStatus,
  CouponRedemptionStatusValues,
} from '@domain/enums/coupon-redemption-status';
import { CouponType, CouponTypeValues } from '@domain/enums/coupon-type';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `CouponController::indexFilters` whitelists
 * `search, type, isActive, active, firstOrderOnly, valueRange, dateRange`
 * before merging the acting tenant in server-side — so `tenantId` is neither
 * needed nor accepted from here.
 *
 * `CouponFilter` implements two more that the index never forwards:
 * `isStackable` and `expired`. `expired` *is* forwarded by `exportFilters`,
 * which is the only place it can be used; neither is offered as a control,
 * because a filter that silently does nothing is worse than no filter.
 *
 * **`isActive` and `active` are different questions.** `isActive` reads the
 * flag; `active` also requires the window (`starts_at`/`ends_at`) to contain
 * now. A coupon can be `is_active = 1` and not yet live.
 *
 * Sorting goes through `BaseController::indexSortableColumns`; see
 * {@link COUPON_SORTABLE_COLUMNS}.
 */
export interface CouponFilters {
  type: CouponType;
  /** The stored flag. */
  isActive: 0 | 1;
  /** The flag *and* the date window — "usable right now". */
  active: 0 | 1;
  firstOrderOnly: 0 | 1;
}

export const COUPON_FILTER_SPEC: FilterSpec<CouponFilters> = {
  type: enumQueryValue(CouponTypeValues),
  isActive: zeroOrOneQueryValue,
  active: zeroOrOneQueryValue,
  firstOrderOnly: zeroOrOneQueryValue,
};

export type CouponPageQuery = ListQuery<CouponFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `coupons`.
 * `name` lives on `coupon_translations` and is not sortable.
 */
export const COUPON_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'code',
  'type',
  'value',
  'is_active',
] as const;

/**
 * `CouponController::redemptions` whitelists
 * `search, userId, orderId, status, amountRange, dateRange`. The two ranges
 * have no shared control, so they are not modelled — the same call every other
 * list on this surface makes.
 */
export interface CouponRedemptionFilters {
  status: CouponRedemptionStatus;
  userId: number;
  orderId: number;
}

export const COUPON_REDEMPTION_FILTER_SPEC: FilterSpec<CouponRedemptionFilters> = {
  status: enumQueryValue(CouponRedemptionStatusValues),
  userId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
};

export type CouponRedemptionPageQuery = ListQuery<CouponRedemptionFilters>;
