import { I18nService } from '@core/i18n/i18n.service';
import { ProductPriceTypeValues } from '@domain/enums/product-price-type';
import { ProductPrice } from '@domain/models/pricing.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

/**
 * The variant is the row's subject, so it leads. `ProductPriceResource` embeds
 * only `{ id, sku }`, and there is no variant detail page on this surface, so
 * the SKU renders as text rather than a link.
 */
export function productPriceColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<ProductPrice>[] {
  const dash = i18n.instant('productPrices.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'product', id: row.variant?.product_id }),
      key: 'variant',
      header: i18n.instant('productPrices.columns.variant'),
      cell: (row) => row.variant?.sku || `${i18n.instant('relationships.variant')} #${row.variant_id}`,
    },
    { key: 'type', header: i18n.instant('productPrices.columns.type') },
    { key: 'price', header: i18n.instant('productPrices.columns.price'), align: 'end' },
    {
      key: 'min_quantity',
      header: i18n.instant('productPrices.columns.minQuantity'),
      align: 'end',
    },
    { key: 'window', header: i18n.instant('productPrices.columns.window') },
    { key: 'is_active', header: i18n.instant('productPrices.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('productPrices.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function productPriceFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('productPrices.filters.type'),
      options: ProductPriceTypeValues.map((value) => ({
        label: i18n.instant(`productPrices.types.${value}`),
        value,
      })),
    },
    {
      key: 'active',
      label: i18n.instant('productPrices.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}

export function productPriceStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}

/**
 * The window a rule applies in, as one cell.
 *
 * Both ends are nullable and mean different things: no start is "already in
 * effect", no end is "until further notice". Two date columns would show two
 * dashes and say neither.
 */
export function priceWindowLabel(price: ProductPrice, i18n: I18nService, locale: string): string {
  const dash = i18n.instant('productPrices.emptyValue');
  const from = price.start_at
    ? formatBackendUtcDateTime(price.start_at, locale, 'mediumDate', dash)
    : null;
  const to = price.end_at
    ? formatBackendUtcDateTime(price.end_at, locale, 'mediumDate', dash)
    : null;

  if (!from && !to) {
    return i18n.instant('productPrices.window.always');
  }
  if (from && !to) {
    return i18n.instant('productPrices.window.from', { date: from });
  }
  if (!from && to) {
    return i18n.instant('productPrices.window.until', { date: to });
  }
  return i18n.instant('productPrices.window.between', { from, to });
}
