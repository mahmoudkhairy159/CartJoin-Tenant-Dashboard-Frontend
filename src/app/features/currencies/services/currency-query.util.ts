import { QueryParamValue } from '@core/api/query-params.util';
import { BaseListQuery, ListQuerySort } from '@shared/utils/list-query';
import { CURRENCY_SORTABLE_COLUMNS, CurrencyListQuery } from '../models/currency-filters.model';

export const CURRENCY_DROPDOWN_PAGE_SIZE = 100;

export function currencySortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(CURRENCY_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function currencyListParams(query: CurrencyListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    code: query.code,
    isActive: query.isActive,
    createdBy: query.createdBy,
    updatedBy: query.updatedBy,
    ...currencySortParams(query.sort),
  };
}

export function currencyBaseParams(query: BaseListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    ...currencySortParams(query.sort),
  };
}

