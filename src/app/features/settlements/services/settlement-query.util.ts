import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  PayoutPageQuery,
  SettlementPageQuery,
  SettlementSettingPageQuery,
} from '../models/settlement-filters.model';

/** Every list in this module reads `per_page` and defaults to 15. */
export const SETTLEMENT_PAGE_SIZE = 15;

export function settlementListParams(query: SettlementPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? SETTLEMENT_PAGE_SIZE,
    search: query.search,
    status: query.status,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    settlementNumber: query.settlementNumber,
    periodFrom: query.periodFrom,
    periodTo: query.periodTo,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function payoutListParams(query: PayoutPageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? SETTLEMENT_PAGE_SIZE,
    search: query.search,
    status: query.status,
    vendorId: query.vendorId,
    settlementId: query.settlementId,
    currencyId: query.currencyId,
    payoutNumber: query.payoutNumber,
    transferReference: query.transferReference,
    staleProcessing: query.staleProcessing,
    paidMissingEvidence: query.paidMissingEvidence,
    ...rangeQueryParams('amountRange', query.amountRange),
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

export function settlementSettingListParams(
  query: SettlementSettingPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? SETTLEMENT_PAGE_SIZE,
    search: query.search,
    vendorId: query.vendorId,
    currencyId: query.currencyId,
    cadence: query.cadence,
    isEnabled: query.isEnabled,
  };
}
