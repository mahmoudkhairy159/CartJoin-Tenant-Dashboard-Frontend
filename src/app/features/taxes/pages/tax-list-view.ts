import { I18nService } from '@core/i18n/i18n.service';
import { TaxListItem } from '@domain/models/tax.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';

export function taxStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('taxes.status.active'),
    0: i18n.instant('taxes.status.inactive'),
  };
}

export function taxSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('taxes.sort.field'),
    directionLabel: i18n.instant('taxes.sort.direction'),
    noneLabel: i18n.instant('taxes.sort.none'),
    ascendingLabel: i18n.instant('taxes.sort.ascending'),
    descendingLabel: i18n.instant('taxes.sort.descending'),
    options: [
      { label: i18n.instant('taxes.sort.options.id'), value: 'id' },
      { label: i18n.instant('taxes.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('taxes.sort.options.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('taxes.columns.code'), value: 'code' },
      { label: i18n.instant('taxes.columns.rate'), value: 'rate' },
      { label: i18n.instant('taxes.columns.status'), value: 'is_active' },
    ],
  };
}

export function taxColumns(
  i18n: I18nService,
  options: { includeCountry?: boolean } = {},
): readonly DataTableColumn<TaxListItem>[] {
  const includeCountry = options.includeCountry !== false;

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row: TaxListItem) => ({ type: 'tax' as const, id: row.id }),
      key: 'code',
      header: i18n.instant('taxes.columns.code'),
    },
    {
      reference: (row: TaxListItem) => ({ type: 'tax' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('taxes.columns.name'),
    },
    { key: 'rate', header: i18n.instant('taxes.columns.rate') },
    ...(includeCountry
      ? [
          {
            // Geo has no detail page on this surface, so the country is a
            // label rather than a link that would 404.
            key: 'country_name' as const,
            header: i18n.instant('taxes.columns.country'),
          },
        ]
      : []),
    { key: 'is_active', header: i18n.instant('taxes.columns.status') },
    { key: 'actions', header: i18n.instant('taxes.columns.actions') },
  ];
}

export function taxFilters(
  i18n: I18nService,
  countrySource: EntitySelectSource,
  options: { includeCountry?: boolean } = {},
): readonly FilterDefinition[] {
  const includeCountry = options.includeCountry !== false;

  return [
    ...(includeCountry
      ? [
          {
            kind: 'entity' as const,
            key: 'countryId',
            label: i18n.instant('taxes.filters.country'),
            source: countrySource,
          },
        ]
      : []),
    {
      key: 'isActive',
      label: i18n.instant('taxes.filters.status'),
      options: [
        { label: i18n.instant('taxes.status.active'), value: 1 },
        { label: i18n.instant('taxes.status.inactive'), value: 0 },
      ],
    },
  ];
}
