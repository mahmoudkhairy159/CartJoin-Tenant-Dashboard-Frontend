import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The four scalar keys `CategoryController::indexFilters()` whitelists that a
 * list screen can carry (`search` comes from the base query; `dateRange` is
 * deliberately not exposed — see the note in `categories-api.service.ts`).
 * All are implemented in `CategoryFilter`. There is no "roots only" filter:
 * `parentId` reaches the filter as `where('parent_id', $id)` and a `null`
 * serialises to the string `"null"`, which matches nothing.
 */
export interface CategoryFilters {
  parentId: number;
  isActive: 0 | 1;
}

export const CATEGORY_FILTER_SPEC: FilterSpec<CategoryFilters> = {
  parentId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type CategoryListQuery = ListQuery<CategoryFilters>;

export interface CategoryDropdownQuery {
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
