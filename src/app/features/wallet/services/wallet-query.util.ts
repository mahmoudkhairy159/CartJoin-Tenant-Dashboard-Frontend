import { QueryParamValue } from '@core/api/query-params.util';
import {
  WalletAccountPageQuery,
  WalletAdjustmentPageQuery,
  WalletCasePageQuery,
  WalletLedgerPageQuery,
} from '../models/wallet-filters.model';

/**
 * Every wallet list reads `per_page` and defaults to 15; the account, ledger
 * and case services additionally clamp it to 100, so asking for more silently
 * returns fewer rows than requested.
 */
export const WALLET_PAGE_SIZE = 15;
export const WALLET_MAX_PAGE_SIZE = 100;

/** Filter keys here are **snake_case**, matching the `$request->only` lists. */
export function walletAccountListParams(
  query: WalletAccountPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? WALLET_PAGE_SIZE,
    search: query.search,
    status: query.status,
    currency_id: query.currency_id,
  };
}

export function walletLedgerListParams(
  query: WalletLedgerPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? WALLET_PAGE_SIZE,
    entry_type: query.entry_type,
    date_from: query.date_from,
    date_to: query.date_to,
  };
}

export function walletAdjustmentListParams(
  query: WalletAdjustmentPageQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? WALLET_PAGE_SIZE,
    search: query.search,
    status: query.status,
    direction: query.direction,
  };
}

export function walletCaseListParams(query: WalletCasePageQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? WALLET_PAGE_SIZE,
    search: query.search,
    status: query.status,
    severity: query.severity,
    case_type: query.case_type,
  };
}
