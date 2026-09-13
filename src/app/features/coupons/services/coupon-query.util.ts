import { QueryParamValue } from '@core/api/query-params.util';
import { sortQueryParams } from '@shared/utils/list-query';
import {
  COUPON_SORTABLE_COLUMNS,
  CouponPageQuery,
  CouponRedemptionPageQuery,
} from '../models/coupon-filters.model';

/** `BaseController::handleIndex` reads `per_page` and defaults to 10. */
export const COUPON_PAGE_SIZE = 10;

/** `CouponController::redemptions` reads `per_page` and defaults to 10 too. */
export const COUPON_REDEMPTION_PAGE_SIZE = 10;

export function couponListParams(query: CouponPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? COUPON_PAGE_SIZE,
    search: query.search,
    type: query.type,
    isActive: query.isActive,
    active: query.active,
    firstOrderOnly: query.firstOrderOnly,
    ...sortQueryParams(query.sort, COUPON_SORTABLE_COLUMNS),
  };
}

/**
 * The export carries the list's filters and **not its paging**: an export of
 * "page 3" is never what the operator meant. Sorting is dropped for the same
 * reason — a spreadsheet is sorted in the spreadsheet.
 */
export function couponExportParams(query: CouponPageQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    type: query.type,
    isActive: query.isActive,
    active: query.active,
    firstOrderOnly: query.firstOrderOnly,
  };
}

export function couponRedemptionListParams(
  query: CouponRedemptionPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? COUPON_REDEMPTION_PAGE_SIZE,
    search: query.search,
    status: query.status,
    userId: query.userId,
    orderId: query.orderId,
  };
}
