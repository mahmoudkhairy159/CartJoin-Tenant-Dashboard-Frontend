import { I18nService } from '@core/i18n/i18n.service';
import { FlashSaleStatus, FlashSaleStatusValues } from '@domain/enums/flash-sale-status';
import { FlashSale, FlashSaleProduct } from '@domain/models/flash-sale.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function flashSaleColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<FlashSale>[] {
  const dash = i18n.instant('flashSales.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'flash-sale' as const, id: row.id }),
    },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      key: 'name',
      header: i18n.instant('flashSales.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'status', header: i18n.instant('flashSales.columns.status') },
    {
      key: 'products_count',
      header: i18n.instant('flashSales.columns.products'),
      cell: (row) => row.products_count ?? dash,
      align: 'end',
    },
    {
      key: 'starts_at',
      header: i18n.instant('flashSales.columns.startsAt'),
      cell: (row) => formatBackendUtcDateTime(row.starts_at, locale, 'medium', dash),
    },
    {
      key: 'ends_at',
      header: i18n.instant('flashSales.columns.endsAt'),
      cell: (row) => formatBackendUtcDateTime(row.ends_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function flashSaleFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('flashSales.filters.status'),
      options: FlashSaleStatusValues.map((value) => ({
        label: i18n.instant(`flashSales.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function flashSaleStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    FlashSaleStatusValues.map((value) => [value, i18n.instant(`flashSales.statuses.${value}`)]),
  );
}

/** A draft is waiting for someone; a cancelled sale never ran. */
export function flashSaleStatusVariant(status: FlashSaleStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [FlashSaleStatus.ACTIVE],
    negative: [FlashSaleStatus.CANCELLED],
    inactive: [FlashSaleStatus.ENDED],
    neutral: [FlashSaleStatus.DRAFT],
  });
}

// ---------------------------------------------------------------------------
// Sale products
// ---------------------------------------------------------------------------

export function flashSaleProductColumns(
  i18n: I18nService,
): readonly DataTableColumn<FlashSaleProduct>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'variant_id',
      header: i18n.instant('flashSaleProducts.columns.variant'),
      cell: (row) => row.variant_sku || row.product_name || `#${row.variant_id}`,
    },
    {
      key: 'sale_price',
      header: i18n.instant('flashSaleProducts.columns.salePrice'),
      align: 'end',
    },
    { key: 'stock', header: i18n.instant('flashSaleProducts.columns.stock'), align: 'end' },
    {
      key: 'sold_count',
      header: i18n.instant('flashSaleProducts.columns.sold'),
      align: 'end',
    },
    { key: 'held_count', header: i18n.instant('flashOperations.held'), align: 'end' },
    { key: 'per_buyer_limit', header: i18n.instant('flashOperations.perBuyerLimit'), align: 'end' },
    { key: 'is_active', header: i18n.instant('flashSaleProducts.columns.status') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * Remaining stock, as text.
 *
 * `stock_limit` of `null` means the line is unlimited — which the resource
 * reports as a `null` `remaining_stock`, not as zero. Rendering it as a number
 * would turn "no cap" into "sold out".
 */
export function stockLabel(i18n: I18nService, product: FlashSaleProduct): string {
  return product.stock_limit === null
    ? i18n.instant('flashSaleProducts.stock.unlimited')
    : i18n.instant('flashSaleProducts.stock.remaining', {
        remaining: product.remaining_stock ?? 0,
        limit: product.stock_limit,
      });
}

export function saleProductStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}
