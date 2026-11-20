import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The keys `CategoryController::indexFilters()` whitelists that a list screen
 * can carry — `search` comes from the base query. All are implemented in
 * `CategoryFilter`. There is no "roots only" filter: `parentId` reaches the
 * filter as `where('parent_id', $id)` and a `null` serialises to the string
 * `"null"`, which matches nothing.
 */
export interface CategoryFilters {
  parentId: number;
  isActive: 0 | 1;
  /** `whereBetween('created_at', $dates)` — exactly two elements or ignored. */
  dateRange: readonly [string, string];
}

export const CATEGORY_FILTER_SPEC: FilterSpec<CategoryFilters> = {
  parentId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CategoryListQuery = ListQuery<CategoryFilters>;

export interface CategoryDropdownQuery {
  page?: number;
  excludeSubtreeId?: number;
  search?: string;
  per_page?: number;
  parentId?: number;
  isActive?: 0 | 1;
}

/**
 * `BaseController::indexSortableColumns()` — the base three plus `is_active`,
 * which physically exists on `categories`. `name` and `slug` live on
 * `category_translations` and are not sortable.
 */
export const CATEGORY_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at', 'is_active'] as const;
