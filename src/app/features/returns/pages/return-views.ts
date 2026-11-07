import { I18nService } from '@core/i18n/i18n.service';
import { ReturnRefundMethodValues } from '@domain/enums/return-refund-method';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import { OrderReturn, ReturnItem } from '@domain/models/order-return.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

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
    {
      // Self-referencing, like the admin surface's return list: the table
      // wraps the cell in exactly one `app-entity-link`, so the number is the
      // click target without the template hand-rolling a second anchor next
      // to the already-clickable row.
      reference: (row) => ({ type: 'return' as const, id: row.id }),
      key: 'return_number',
      header: i18n.instant('returns.columns.number'),
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('returns.columns.order'),
      cell: (row) => (row.order_number || `${i18n.instant('relationships.order')} #${row.order_id}`),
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

/**
 * The lines of one return, for `app-data-table`.
 *
 * `condition_label` and `vendor_recommendation_label` are resolved
 * server-side, so no client map can drift from them. The vendor's
 * recommendation is advisory: the store still decides.
 */
export function returnItemColumns(i18n: I18nService): readonly DataTableColumn<ReturnItem>[] {
  const dash = i18n.instant('returns.emptyValue');

  return [
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'order_item_id',
      header: i18n.instant('returns.items.item'),
      cell: (row) => (row.product_name || row.sku || `${i18n.instant('relationships.orderItem')} #${row.order_item_id}`),
    },
    {
      key: 'quantity_requested',
      header: i18n.instant('returns.items.requested'),
      align: 'end',
    },
    {
      key: 'quantity_received',
      header: i18n.instant('returns.items.received'),
      align: 'end',
      cell: (row) => row.quantity_received ?? dash,
    },
    {
      key: 'condition',
      header: i18n.instant('returns.items.condition'),
      cell: (row) => row.condition_label ?? dash,
    },
    {
      key: 'vendor_recommendation',
      header: i18n.instant('returns.items.vendorAdvice'),
      cell: (row) => row.vendor_recommendation_label ?? dash,
    },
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
  return statusTone(status, {
    positive: [ReturnStatus.REFUNDED, ReturnStatus.EXCHANGED],
    pending: [ReturnStatus.PENDING],
    negative: [ReturnStatus.REJECTED],
    neutral: [ReturnStatus.RESTOCKED, ReturnStatus.RECEIVED, ReturnStatus.APPROVED],
  });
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
