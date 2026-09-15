import { I18nService } from '@core/i18n/i18n.service';
import { OrderPaymentStatus, OrderPaymentStatusValues } from '@domain/enums/order-payment-status';
import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import { ShippingStatus, ShippingStatusValues } from '@domain/enums/shipping-status';
import { Order } from '@domain/models/order.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function orderColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Order>[] {
  const dash = i18n.instant('orders.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'order' as const, id: row.id }),
    },
    { key: 'order_number', header: i18n.instant('orders.columns.number') },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'customer',
      header: i18n.instant('orders.columns.customer'),
      cell: (row) => row.user?.name ?? dash,
    },
    { key: 'status', header: i18n.instant('orders.columns.status') },
    { key: 'payment_status', header: i18n.instant('orders.columns.payment') },
    { key: 'shipping_status', header: i18n.instant('orders.columns.shipping') },
    { key: 'grand_total', header: i18n.instant('orders.columns.total'), align: 'end' },
    {
      key: 'placed_at',
      header: i18n.instant('orders.columns.placedAt'),
      cell: (row) =>
        formatBackendUtcDateTime(row.placed_at ?? row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function orderFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('orders.filters.status'),
      options: OrderStatusValues.map((value) => ({
        label: i18n.instant(`orders.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'paymentStatus',
      label: i18n.instant('orders.filters.payment'),
      options: OrderPaymentStatusValues.map((value) => ({
        label: i18n.instant(`orders.paymentStatuses.${value}`),
        value,
      })),
    },
    {
      key: 'shippingStatus',
      label: i18n.instant('orders.filters.shipping'),
      options: ShippingStatusValues.map((value) => ({
        label: i18n.instant(`orders.shippingStatuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Colour follows what the operator has to do about it, not where the order sits
 * in the sequence: delivered and refunded are both finished, but only one of
 * them is a good outcome, and both cancelled and refunded are "no longer
 * selling this" rather than failures.
 */
export function orderStatusVariant(status: OrderStatus): StatusChipVariant {
  switch (status) {
    case OrderStatus.DELIVERED:
      return 'success';
    case OrderStatus.PENDING:
    case OrderStatus.REFUND_REQUESTED:
      return 'warning';
    case OrderStatus.CANCELLED:
      return 'danger';
    case OrderStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function paymentStatusVariant(status: OrderPaymentStatus | null): StatusChipVariant {
  switch (status) {
    case OrderPaymentStatus.PAID:
      return 'success';
    case OrderPaymentStatus.FAILED:
      return 'danger';
    case OrderPaymentStatus.PENDING:
    case OrderPaymentStatus.AWAITING_CONFIRMATION:
    case OrderPaymentStatus.PENDING_APPROVAL:
      return 'warning';
    case OrderPaymentStatus.REFUNDED:
    case OrderPaymentStatus.PARTIAL_REFUND:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function shippingStatusVariant(status: ShippingStatus | null): StatusChipVariant {
  switch (status) {
    case ShippingStatus.DELIVERED:
      return 'success';
    case ShippingStatus.RETURNED:
      return 'danger';
    case ShippingStatus.PENDING:
      return 'warning';
    default:
      return 'neutral';
  }
}

export function orderStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    OrderStatusValues.map((value) => [value, i18n.instant(`orders.statuses.${value}`)]),
  );
}

export function paymentStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    OrderPaymentStatusValues.map((value) => [
      value,
      i18n.instant(`orders.paymentStatuses.${value}`),
    ]),
  );
}

export function shippingStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ShippingStatusValues.map((value) => [value, i18n.instant(`orders.shippingStatuses.${value}`)]),
  );
}

/**
 * The money rows of an order summary, in the order they build up to the total.
 *
 * Every value stays the **string the API sent** — no arithmetic, no
 * reformatting. A row is omitted when its amount is absent or zero, so an
 * order with no coupon does not show an empty coupon line.
 */
export function orderTotalRows(
  order: Order,
): readonly { labelKey: string; value: string; emphasis?: boolean }[] {
  const rows: { labelKey: string; value: string; emphasis?: boolean }[] = [
    { labelKey: 'orders.totals.subtotal', value: order.subtotal },
  ];

  const optional: readonly [string, string | null | undefined][] = [
    ['orders.totals.discount', order.discount_total],
    ['orders.totals.couponDiscount', order.coupon_discount],
    ['orders.totals.tax', order.tax_total],
    ['orders.totals.shipping', order.shipping_total],
  ];

  for (const [labelKey, value] of optional) {
    if (hasAmount(value)) {
      rows.push({ labelKey, value: value as string });
    }
  }

  rows.push({ labelKey: 'orders.totals.grandTotal', value: order.grand_total, emphasis: true });

  // Credit applied before anything is charged externally. Shown only when used,
  // because most orders use neither.
  for (const [labelKey, value] of [
    ['orders.totals.giftCard', order.gift_card_total],
    ['orders.totals.wallet', order.wallet_total],
  ] as const) {
    if (hasAmount(value)) {
      rows.push({ labelKey, value: value as string });
    }
  }

  if (order.payable_total !== order.grand_total) {
    rows.push({ labelKey: 'orders.totals.payable', value: order.payable_total, emphasis: true });
  }

  return rows;
}

/** A decimal string counts as absent when it is missing, empty, or all zeros. */
function hasAmount(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value === '') {
    return false;
  }
  return /[1-9]/.test(value);
}
