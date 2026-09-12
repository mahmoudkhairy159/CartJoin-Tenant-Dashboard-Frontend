import { QueryParamValue } from '@core/api/query-params.util';
import {
  LoyaltyAccountPageQuery,
  LoyaltyAdjustmentPageQuery,
  LoyaltyPlainPageQuery,
} from '../models/loyalty-filters.model';

/** Every loyalty list reads `per_page` and defaults to 15. */
export const LOYALTY_PAGE_SIZE = 15;

export function loyaltyPlainListParams(
  query: LoyaltyPlainPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? LOYALTY_PAGE_SIZE,
  };
}

export function loyaltyAccountListParams(
  query: LoyaltyAccountPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? LOYALTY_PAGE_SIZE,
    status: query.status,
    // Snake case, unlike the camelCase filters the rest of the surface uses —
    // `listAccounts` reads `$filters['tier_id']` literally.
    tier_id: query.tier_id,
  };
}

export function loyaltyAdjustmentListParams(
  query: LoyaltyAdjustmentPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? LOYALTY_PAGE_SIZE,
    status: query.status,
  };
}
