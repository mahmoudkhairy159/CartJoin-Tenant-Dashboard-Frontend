import { I18nService } from '@core/i18n/i18n.service';
import { ReturnRefundMethodValues } from '@domain/enums/return-refund-method';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import { OrderReturn } from '@domain/models/order-return.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function returnColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<OrderReturn>[] {
  const dash = i18n.instant('returns.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'return' as const, id: row.id }),
    },
    { key: 'return_number', header: i18n.instant('returns.columns.number') },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('returns.columns.order'),
      cell: (row) => `#${row.order_id}`,
    },
    { key: 'status', header: i18n.instant('returns.columns.status') },
    {
      key: 'reason',
      header: i18n.instant('returns.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      // Resolved server-side, so no client-side map can drift from it.
      key: 'refund_method',
      header: i18n.instant('returns.columns.refundMethod'),
      cell: (row) => row.refund_method_label ?? dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('returns.columns.requestedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function returnFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('returns.filters.status'),
      options: ReturnStatusValues.map((value) => ({
        label: i18n.instant(`returns.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'refundMethod',
      label: i18n.instant('returns.filters.refundMethod'),
      options: ReturnRefundMethodValues.map((value) => ({
        label: i18n.instant(`returns.refundMethods.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Pending needs a decision, so it prompts. Rejected is the store declining;
 * refunded and exchanged are settled outcomes. Received and restocked are
 * work in progress.
 */
export function returnStatusVariant(status: ReturnStatus | null): StatusChipVariant {
  switch (status) {
    case ReturnStatus.REFUNDED:
    case ReturnStatus.EXCHANGED:
      return 'success';
    case ReturnStatus.PENDING:
      return 'warning';
    case ReturnStatus.REJECTED:
      return 'danger';
    case ReturnStatus.RESTOCKED:
    case ReturnStatus.RECEIVED:
    case ReturnStatus.APPROVED:
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function returnStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    ReturnStatusValues.map((value) => [value, i18n.instant(`returns.statuses.${value}`)]),
  );
}

export function returnRefundMethodLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    ReturnRefundMethodValues.map((value) => [
      value,
      i18n.instant(`returns.refundMethods.${value}`),
    ]),
  );
}
