import { I18nService } from '@core/i18n/i18n.service';
import { Category } from '@domain/models/category.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CategoriesApiService } from '../services/categories-api.service';

export function categoryStatusLabels(i18n: I18nService): Record<0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

/**
 * The list columns. The owning tenant is resolved client-side: `indexWith()`
 * loads only `['translations', 'parent']`, so `tenant` is absent on list rows
 * and the column joins against the cached `/tenants/list-dropdown` projection
 * (plan §5.2 / §6.7).
 */
export function categoryListColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Category>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'category' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('categories.columns.name'),
      cell: (row) => row.name,
    },
    {
      key: 'slug',
      header: i18n.instant('categories.columns.slug'),
      cell: (row) => row.slug,
    },
    {
      reference: (row) => ({ type: 'category' as const, id: row.parent_id }),
      key: 'parent',
      header: i18n.instant('categories.columns.parent'),
      cell: (row) => row.parent?.name ?? i18n.instant('categories.rootLevel'),
    },
    { key: 'is_active', header: i18n.instant('categories.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('categories.columns.createdAt'),
      cell: (row) =>
        formatBackendUtcDateTime(
          row.created_at,
          locale,
          'medium',
          i18n.instant('categories.emptyValue'),
        ),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function categoryListFilters(
  i18n: I18nService,
  parentSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'parentId',
      label: i18n.instant('categories.filters.parent'),
      source: parentSource,
    },
    {
      key: 'isActive',
      label: i18n.instant('categories.filters.status'),
      options: statusOptions(i18n),
    },
    {
      // `whereBetween('created_at', $dates)`; the URL carries the pair as one
      // `from,to` scalar and the query util splits it into the
      // `dateRange[0]`/`dateRange[1]` array the filter class requires.
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('categories.filters.dateRange'),
      placeholder: i18n.instant('categories.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

export function categorySortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    // Only columns `BaseController` will sort by — `name` is translated.
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('categories.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('categories.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('categories.columns.status'), value: 'is_active' },
    ],
  };
}

/** Builds the parent filter's picker from the category dropdown feed. */
export function categoryParentFilterSource(api: CategoriesApiService): EntitySelectSource {
  return (query) =>
    api.dropdown({
      search: query.search,
      per_page: query.per_page,
    });
}

function statusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('status.active'), value: 1 },
    { label: i18n.instant('status.inactive'), value: 0 },
  ];
}
