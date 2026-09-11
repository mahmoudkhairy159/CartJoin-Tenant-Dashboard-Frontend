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
 * Mirrors the default `indexSortableColumns()` allowlist — `CategoryController`
 * does not override it, so only `id`, `created_at`, `updated_at` are sortable;
 * anything else degrades silently to `created_at` server-side.
 */
export const CATEGORY_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
