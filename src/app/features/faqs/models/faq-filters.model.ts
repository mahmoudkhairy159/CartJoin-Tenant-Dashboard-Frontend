import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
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
 * `dateRange` is `whereBetween('created_at', $dates)` on both classes, and both
 * return the builder untouched unless given exactly two elements — so the URL
 * carries the pair as one `from,to` scalar and the API service splits it into
 * the query array Laravel reads.
 */
export interface FaqFilters {
  search: string;
  faqCategoryId: number;
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const FAQ_FILTER_SPEC: FilterSpec<FaqFilters> = {
  search: stringQueryValue,
  faqCategoryId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type FaqListQuery = ListQuery<FaqFilters>;

export interface FaqCategoryFilters {
  search: string;
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const FAQ_CATEGORY_FILTER_SPEC: FilterSpec<FaqCategoryFilters> = {
  search: stringQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type FaqCategoryListQuery = ListQuery<FaqCategoryFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `faq_categories`.
 * `name` and `slug` live on `faq_category_translations` and are not sortable.
 */
export const FAQ_CATEGORY_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sort_order',
  'is_active',
] as const;

/** The page sizes every FAQ list offers. */
export const FAQ_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
