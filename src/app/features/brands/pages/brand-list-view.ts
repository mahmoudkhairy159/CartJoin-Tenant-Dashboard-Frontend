import { I18nService } from '@core/i18n/i18n.service';
import { Brand } from '@domain/models/brand.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function brandStatusLabels(i18n: I18nService): Record<0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

/**
 * The list columns. The owning tenant is resolved client-side: the admin
 * controller eager-loads only `['translations']`, so `tenant` is absent on
 * every row and the column joins the cached `/tenants/list-dropdown`
 * projection (plan §5.2 / §6.7). `updated_at` renders blank on list rows —
 * the index `select()` omits it.
 */
export function brandListColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Brand>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'brand' as const, id: row.id }),
      cellOwnsReference: true,
      key: 'name',
      header: i18n.instant('brands.columns.name'),
      cell: (row) => row.name,
    },
    {
      key: 'slug',
      header: i18n.instant('brands.columns.slug'),
      cell: (row) => row.slug,
    },
    {
      key: 'website_url',
      header: i18n.instant('brands.columns.website'),
      cell: (row) => row.website_url,
    },
    {
      key: 'sort_order',
      header: i18n.instant('brands.columns.order'),
      align: 'end',
      cell: (row) => row.sort_order ?? i18n.instant('brands.emptyValue'),
    },
    { key: 'is_active', header: i18n.instant('brands.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('brands.columns.createdAt'),
      cell: (row) =>
        formatBackendUtcDateTime(
          row.created_at,
          locale,
          'medium',
          i18n.instant('brands.emptyValue'),
        ),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function brandListFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('brands.filters.status'),
      options: statusOptions(i18n),
    },
    {
      kind: 'text',
      key: 'websiteUrl',
      label: i18n.instant('brands.filters.website'),
      placeholder: i18n.instant('brands.filters.websitePlaceholder'),
      dir: 'ltr',
    },
    {
      // `whereBetween('created_at', $dates)`; the URL carries the pair as one
      // `from,to` scalar and the query util splits it into the
      // `dateRange[0]`/`dateRange[1]` array the filter class requires.
      kind: 'date-range',
      key: 'dateRange',
      label: i18n.instant('brands.filters.dateRange'),
    },
  ];
}

export function brandSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    // Only columns `BaseController` will sort by — `name` is translated.
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('brands.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('brands.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('brands.columns.order'), value: 'sort_order' },
      { label: i18n.instant('brands.columns.status'), value: 'is_active' },
    ],
  };
}

function statusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('status.active'), value: 1 },
    { label: i18n.instant('status.inactive'), value: 0 },
  ];
}
