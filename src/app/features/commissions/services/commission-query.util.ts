import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  CommissionAdjustmentPageQuery,
  CommissionPageQuery,
  CommissionRulePageQuery,
} from '../models/commission-filters.model';

/** Every commission list reads `per_page` and defaults to 15. */
export const COMMISSION_PAGE_SIZE = 15;

/**
 * Filter keys are the `ModelFilter` methods' **camelCase** names, and the two
 * ranges must go out as real two-element query arrays (`amountRange[0]`,
 * `amountRange[1]`) — eloquent-filter hands the method whatever the query
 * decodes to, and a comma-delimited scalar would arrive as a string the
 * filter's `count($range) === 2` guard rejects.
 *
 * No builder here sends a tenant scope, though every filter class implements
 * one.
 */
export function commissionListParams(query: CommissionPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? COMMISSION_PAGE_SIZE,
    search: query.search,
    orderId: query.orderId,
    orderItemId: query.orderItemId,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    status: query.status,
    resolutionSource: query.resolutionSource,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function commissionRuleListParams(
  query: CommissionRulePageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? COMMISSION_PAGE_SIZE,
    search: query.search,
    status: query.status,
    vendorId: query.vendorId,
    categoryId: query.categoryId,
    productId: query.productId,
    type: query.type,
  };
}

export function commissionAdjustmentListParams(
  query: CommissionAdjustmentPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? COMMISSION_PAGE_SIZE,
    search: query.search,
    vendorId: query.vendorId,
    orderId: query.orderId,
    orderItemId: query.orderItemId,
    refundId: query.refundId,
    orderItemCommissionId: query.orderItemCommissionId,
    currencyId: query.currencyId,
    type: query.type,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
