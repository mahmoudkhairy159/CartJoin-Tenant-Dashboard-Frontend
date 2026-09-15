import { I18nService } from '@core/i18n/i18n.service';
import { PromotionStatus, PromotionStatusValues } from '@domain/enums/promotion-status';
import { Promotion } from '@domain/models/promotion.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function promotionColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Promotion>[] {
  const dash = i18n.instant('promotions.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'promotion' as const, id: row.id }),
    },
    { key: 'name', header: i18n.instant('promotions.columns.name') },
    {
      // A free string, not an enum — the backend ships no catalogue for it.
      key: 'type',
      header: i18n.instant('promotions.columns.type'),
      cell: (row) => row.type || dash,
    },
    { key: 'status', header: i18n.instant('promotions.columns.status') },
    {
      key: 'priority',
      header: i18n.instant('promotions.columns.priority'),
      cell: (row) => row.priority ?? dash,
      align: 'end',
    },
    {
      key: 'rules',
      header: i18n.instant('promotions.columns.rules'),
      cell: (row) => row.rules?.length ?? 0,
      align: 'end',
    },
    {
      key: 'rewards',
      header: i18n.instant('promotions.columns.rewards'),
      cell: (row) => row.rewards?.length ?? 0,
      align: 'end',
    },
    {
      key: 'starts_at',
      header: i18n.instant('promotions.columns.startsAt'),
      cell: (row) => formatBackendUtcDateTime(row.starts_at, locale, 'mediumDate', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function promotionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('promotions.filters.status'),
      options: PromotionStatusValues.map((value) => ({
        label: i18n.instant(`promotions.statuses.${value}`),
        value,
      })),
    },
    {
      // A text box rather than a select: `type` is `string|max:100` with no
      // enumerated values anywhere on this guard.
      kind: 'text',
      key: 'type',
      label: i18n.instant('promotions.filters.type'),
      placeholder: i18n.instant('promotions.filters.typePlaceholder'),
      dir: 'ltr',
    },
  ];
}

export function promotionStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    PromotionStatusValues.map((value) => [value, i18n.instant(`promotions.statuses.${value}`)]),
  );
}

/** A draft is waiting for someone to act; a cancelled one went wrong. */
export function promotionStatusVariant(status: PromotionStatus | null): StatusChipVariant {
  switch (status) {
    case PromotionStatus.ACTIVE:
      return 'success';
    case PromotionStatus.CANCELLED:
      return 'danger';
    case PromotionStatus.DRAFT:
      return 'warning';
    case PromotionStatus.ENDED:
      return 'muted';
    default:
      return 'neutral';
  }
}
