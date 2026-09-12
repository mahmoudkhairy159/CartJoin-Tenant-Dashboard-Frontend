import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `FaqFilter` and `FaqCategoryFilter` are reached through the shared
 * `indexFilters()` whitelist, so the keys are the filter methods' camelCase
 * names.
 *
 * Both classes also implement `tenantId`, and both controllers force it to the
 * acting tenant before filtering — so it is deliberately absent here, like
 * everywhere else on this surface.
 *
 * `dateRange` is implemented by both but is not exposed: the shared URL-query
 * pipeline carries scalar filters and there is no shared date-pair control,
 * the same decision brands and categories made.
 */
export interface FaqFilters {
  search: string;
  faqCategoryId: number;
  isActive: 0 | 1;
}

export const FAQ_FILTER_SPEC: FilterSpec<FaqFilters> = {
  search: stringQueryValue,
  faqCategoryId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type FaqListQuery = ListQuery<FaqFilters>;

export interface FaqCategoryFilters {
  search: string;
  isActive: 0 | 1;
}

export const FAQ_CATEGORY_FILTER_SPEC: FilterSpec<FaqCategoryFilters> = {
  search: stringQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type FaqCategoryListQuery = ListQuery<FaqCategoryFilters>;
