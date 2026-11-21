import { I18nService } from '@core/i18n/i18n.service';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { Product } from '@domain/models/product.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

/** Chips are driven by generated enum maps, never the server `_label` fields. */
export function productStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [ProductStatus.DRAFT]: i18n.instant('products.status.draft'),
    [ProductStatus.ACTIVE]: i18n.instant('products.status.active'),
    [ProductStatus.INACTIVE]: i18n.instant('products.status.inactive'),
    [ProductStatus.ARCHIVED]: i18n.instant('products.status.archived'),
    [ProductStatus.UNDER_REVIEW]: i18n.instant('products.status.underReview'),
  };
}

export function productTypeLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [ProductType.SIMPLE]: i18n.instant('products.type.simple'),
    [ProductType.VARIABLE]: i18n.instant('products.type.variable'),
  };
}

export function productWeightUnitOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('products.weightUnit.g'), value: 1 },
    { label: i18n.instant('products.weightUnit.kg'), value: 2 },
    { label: i18n.instant('products.weightUnit.lb'), value: 3 },
  ];
}

/**
 * The list columns. The owning tenant arrives on every row (`indexWith()`
 * eager-loads `tenant` on index AND show) — no client-side join needed,
 * unlike Brands/Categories.
 */
export function productColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Product>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'product' as const, id: row.id }),
      cellOwnsReference: true,
      key: 'name',
      header: i18n.instant('products.columns.name'),
      cell: (row) => row.name ?? row.translations?.['en']?.name,
    },
    {
      key: 'sku',
      header: i18n.instant('products.columns.sku'),
      cell: (row) => row.sku,
    },
    {
      reference: (row) => ({ type: 'brand' as const, id: row.brand_id }),
      key: 'brand',
      header: i18n.instant('products.columns.brand'),
      cell: (row) => row.brand?.name ?? i18n.instant('products.emptyValue'),
    },
    { key: 'type', header: i18n.instant('products.columns.type') },
    { key: 'status', header: i18n.instant('products.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('products.columns.createdAt'),
      cell: (row) =>
        formatBackendUtcDateTime(
          row.created_at,
          locale,
          'medium',
          i18n.instant('products.emptyValue'),
        ),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function productFilters(
  i18n: I18nService,
  sources: {
    brand: EntitySelectSource;
    category: EntitySelectSource;
  },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'brandId',
      label: i18n.instant('products.filters.brand'),
      source: sources.brand,
    },
    {
      kind: 'entity',
      key: 'categoryId',
      label: i18n.instant('products.filters.category'),
      source: sources.category,
    },
    {
      key: 'status',
      label: i18n.instant('products.filters.status'),
      options: [
        { label: i18n.instant('products.status.draft'), value: ProductStatus.DRAFT },
        { label: i18n.instant('products.status.active'), value: ProductStatus.ACTIVE },
        { label: i18n.instant('products.status.inactive'), value: ProductStatus.INACTIVE },
        { label: i18n.instant('products.status.archived'), value: ProductStatus.ARCHIVED },
        { label: i18n.instant('products.status.underReview'), value: ProductStatus.UNDER_REVIEW },
      ],
    },
    {
      key: 'type',
      label: i18n.instant('products.filters.type'),
      options: [
        { label: i18n.instant('products.type.simple'), value: ProductType.SIMPLE },
        { label: i18n.instant('products.type.variable'), value: ProductType.VARIABLE },
      ],
    },
    {
      key: 'isFeatured',
      label: i18n.instant('products.filters.featured'),
      options: [
        { label: i18n.instant('products.featured.yes'), value: 1 },
        { label: i18n.instant('products.featured.no'), value: 0 },
      ],
    },
    {
      // `whereBetween('created_at', $dates)`; the URL carries the pair as one
      // `from,to` scalar and the query util splits it into the
      // `dateRange[0]`/`dateRange[1]` array the filter class requires. The
      // export drops it — `exportFilters()` does not whitelist it.
      kind: 'date-range',
      key: 'dateRange',
      label: i18n.instant('products.filters.dateRange'),
    },
  ];
}

export function productSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('products.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('products.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('products.columns.sku'), value: 'sku' },
      { label: i18n.instant('products.columns.type'), value: 'type' },
      { label: i18n.instant('products.columns.status'), value: 'status' },
    ],
  };
}

/** Weight-unit options for the form select. */
export function weightUnitValues(): readonly WeightUnit[] {
  return [WeightUnit.G, WeightUnit.KG, WeightUnit.LB];
}
