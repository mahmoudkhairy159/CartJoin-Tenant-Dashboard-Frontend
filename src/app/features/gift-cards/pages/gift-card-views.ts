import { I18nService } from '@core/i18n/i18n.service';
import { GiftCardStatus, GiftCardStatusValues } from '@domain/enums/gift-card-status';
import { GiftCardTypeValues } from '@domain/enums/gift-card-type';
import { GiftCard, GiftCardLiabilityRow } from '@domain/models/gift-card.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function giftCardColumns(
  i18n: I18nService,
  locale: string,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<GiftCard>[] {
  const dash = i18n.instant('giftCards.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'masked_code',
      header: i18n.instant('giftCards.columns.code'),
      cell: (row) => row.masked_code ?? dash,
    },
    { key: 'type', header: i18n.instant('giftCards.columns.type') },
    { key: 'status', header: i18n.instant('giftCards.columns.status') },
    {
      key: 'current_balance',
      header: i18n.instant('giftCards.columns.balance'),
      align: 'end',
    },
    {
      key: 'initial_balance',
      header: i18n.instant('giftCards.columns.issued'),
      align: 'end',
    },
    {
      key: 'currency_id',
      header: i18n.instant('giftCards.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    {
      key: 'created_at',
      header: i18n.instant('giftCards.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function giftCardFilters(
  i18n: I18nService,
  currencySource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('giftCards.filters.status'),
      options: GiftCardStatusValues.map((value) => ({
        label: i18n.instant(`giftCards.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'type',
      label: i18n.instant('giftCards.filters.type'),
      options: GiftCardTypeValues.map((value) => ({
        label: i18n.instant(`giftCards.types.${value}`),
        value,
      })),
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('giftCards.filters.currency'),
      source: currencySource,
    },
  ];
}

export function giftCardStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    GiftCardStatusValues.map((value) => [value, i18n.instant(`giftCards.statuses.${value}`)]),
  );
}

export function giftCardTypeLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    GiftCardTypeValues.map((value) => [value, i18n.instant(`giftCards.types.${value}`)]),
  );
}

/**
 * `suspended` is the one that needs someone to decide; `cancelled` is money
 * written off. The two pending states are simply waiting on the customer.
 */
export function giftCardStatusVariant(status: GiftCardStatus | null): StatusChipVariant {
  switch (status) {
    case GiftCardStatus.ACTIVE:
      return 'success';
    case GiftCardStatus.CANCELLED:
      return 'danger';
    case GiftCardStatus.SUSPENDED:
      return 'warning';
    case GiftCardStatus.DEPLETED:
    case GiftCardStatus.EXPIRED:
      return 'muted';
    default:
      return 'neutral';
  }
}

// ---------------------------------------------------------------------------
// Liability
// ---------------------------------------------------------------------------

export function liabilityColumns(
  i18n: I18nService,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<GiftCardLiabilityRow>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'currency_id',
      header: i18n.instant('giftCardLiability.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    { key: 'cards', header: i18n.instant('giftCardLiability.columns.cards'), align: 'end' },
    { key: 'issued', header: i18n.instant('giftCardLiability.columns.issued'), align: 'end' },
    {
      key: 'outstanding',
      header: i18n.instant('giftCardLiability.columns.outstanding'),
      align: 'end',
    },
    { key: 'reserved', header: i18n.instant('giftCardLiability.columns.reserved'), align: 'end' },
    {
      key: 'available',
      header: i18n.instant('giftCardLiability.columns.available'),
      align: 'end',
    },
    { key: 'redeemed', header: i18n.instant('giftCardLiability.columns.redeemed'), align: 'end' },
  ];
}

export function agingColumns(
  i18n: I18nService,
  currencyCode: (id: number) => string,
): readonly DataTableColumn<GiftCardLiabilityRow>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'currency_id',
      header: i18n.instant('giftCardLiability.columns.currency'),
      cell: (row) => currencyCode(row.currency_id),
    },
    {
      key: 'bucket_0_30',
      header: i18n.instant('giftCardLiability.aging.0_30'),
      cell: (row) => row.aging['0_30'],
      align: 'end',
    },
    {
      key: 'bucket_31_90',
      header: i18n.instant('giftCardLiability.aging.31_90'),
      cell: (row) => row.aging['31_90'],
      align: 'end',
    },
    {
      key: 'bucket_91_365',
      header: i18n.instant('giftCardLiability.aging.91_365'),
      cell: (row) => row.aging['91_365'],
      align: 'end',
    },
    {
      key: 'bucket_over_365',
      header: i18n.instant('giftCardLiability.aging.over_365'),
      cell: (row) => row.aging.over_365,
      align: 'end',
    },
  ];
}
