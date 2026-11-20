import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

export interface CurrencyFilters {
  code: string;
  isActive: 0 | 1;
  createdBy: number;
  updatedBy: number;
}

export const CURRENCY_FILTER_SPEC: FilterSpec<CurrencyFilters> = {
  code: stringQueryValue,
  isActive: zeroOrOneQueryValue,
  createdBy: positiveIntegerQueryValue,
  updatedBy: positiveIntegerQueryValue,
};

export type CurrencyListQuery = ListQuery<CurrencyFilters>;

export interface CurrencyDropdownQuery {
  page?: number;
  search?: string;
  per_page?: number;
  isActive?: 0 | 1;
}

export const CURRENCY_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
