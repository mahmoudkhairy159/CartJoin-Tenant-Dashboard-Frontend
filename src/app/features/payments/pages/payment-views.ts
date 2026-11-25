import { I18nService } from '@core/i18n/i18n.service';
import {
  PaymentGatewayProvider,
  PaymentGatewayProviderValues,
} from '@domain/enums/payment-gateway-provider';
import {
  PaymentPaymentStatus,
  PaymentPaymentStatusValues,
} from '@domain/enums/payment-payment-status';
import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import {
  PAYMENT_STATUS_EXPIRED,
  Payment,
  PaymentGateway,
  Refund,
  RefundItem,
} from '@domain/models/payment.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatMoney } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export function paymentColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Payment>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order',
      header: i18n.instant('payments.columns.order'),
      cell: (row) => row.order?.order_number || (row.order_id ? `#${row.order_id}` : dash),
    },
    {
      key: 'provider',
      header: i18n.instant('payments.columns.provider'),
      cell: (row) => row.provider ?? dash,
    },
    { key: 'amount', header: i18n.instant('payments.columns.amount'), align: 'end' },
    {
      key: 'refunded_amount',
      header: i18n.instant('payments.columns.refunded'),
      align: 'end',
    },
    { key: 'status', header: i18n.instant('payments.columns.status') },
    { key: 'has_proof', header: i18n.instant('payments.columns.proof') },
    {
      key: 'paid_at',
      header: i18n.instant('payments.columns.paidAt'),
      cell: (row) => formatBackendUtcDateTime(row.paid_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function paymentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('payments.filters.status'),
      options: [...PaymentPaymentStatusValues, PAYMENT_STATUS_EXPIRED].map((value) => ({
        label: i18n.instant(`payments.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'provider',
      label: i18n.instant('payments.filters.provider'),
      options: PaymentGatewayProviderValues.map((value) => ({
        label: i18n.instant(`payments.providers.${value}`),
        value,
      })),
    },
  ];
}

/**
 * `pending_approval` is the one that needs a human, so it prompts louder than
 * the other waiting states.
 */
export function paymentStatusVariant(status: string | null): StatusChipVariant {
  return statusTone(status, {
    positive: [PaymentPaymentStatus.PAID],
    negative: [PaymentPaymentStatus.FAILED],
    pending: [PaymentPaymentStatus.PENDING_APPROVAL, PaymentPaymentStatus.PENDING, PaymentPaymentStatus.AWAITING_CONFIRMATION],
    neutral: [PaymentPaymentStatus.REFUNDED],
    inactive: [PaymentPaymentStatus.PARTIAL_REFUND, PAYMENT_STATUS_EXPIRED],
  });
}

export function paymentStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    [...PaymentPaymentStatusValues, PAYMENT_STATUS_EXPIRED].map((value) => [
      value,
      i18n.instant(`payments.statuses.${value}`),
    ]),
  );
}

/**
 * Approving or rejecting makes sense while a capture is waiting on the store —
 * the bank-transfer proof under `pending_approval`, **and** cash on delivery
 * under `awaiting_confirmation`, which the backend accepts from the same
 * approve/reject routes because a COD gateway never has proof to look at.
 */
export function awaitsManualCapture(payment: Payment): boolean {
  if (payment.provider !== PaymentGatewayProvider.COD &&
    payment.provider !== PaymentGatewayProvider.BANK_TRANSFER) {
    return false;
  }
  return (
    payment.status === PaymentPaymentStatus.PENDING_APPROVAL ||
    payment.status === PaymentPaymentStatus.AWAITING_CONFIRMATION
  );
}

export function canApproveManualCapture(payment: Payment): boolean {
  if (!awaitsManualCapture(payment)) return false;
  return payment.provider === PaymentGatewayProvider.COD ||
    (payment.provider === PaymentGatewayProvider.BANK_TRANSFER &&
      payment.status === PaymentPaymentStatus.PENDING_APPROVAL && payment.has_proof);
}

// ---------------------------------------------------------------------------
// Gateways
// ---------------------------------------------------------------------------

export function gatewayColumns(i18n: I18nService): readonly DataTableColumn<PaymentGateway>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      key: 'label',
      header: i18n.instant('paymentGateways.columns.label'),
      cell: (row) => row.label,
    },
    {
      key: 'provider',
      header: i18n.instant('paymentGateways.columns.provider'),
      cell: (row) => row.provider_label ?? row.provider ?? dash,
    },
    { key: 'has_config', header: i18n.instant('paymentGateways.columns.credentials') },
    { key: 'is_active', header: i18n.instant('paymentGateways.columns.status') },
    {
      key: 'sort_order',
      header: i18n.instant('paymentGateways.columns.order'),
      cell: (row) => row.sort_order ?? dash,
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function gatewayFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'provider',
      label: i18n.instant('paymentGateways.filters.provider'),
      options: PaymentGatewayProviderValues.map((value) => ({
        label: i18n.instant(`payments.providers.${value}`),
        value,
      })),
    },
    {
      key: 'isActive',
      label: i18n.instant('paymentGateways.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
  ];
}

export function providerLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    PaymentGatewayProviderValues.map((value) => [
      value,
      i18n.instant(`payments.providers.${value}`),
    ]),
  );
}

export function activeLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('status.active'),
    false: i18n.instant('status.inactive'),
  };
}

export function credentialLabels(i18n: I18nService): Record<string, string> {
  return {
    true: i18n.instant('paymentGateways.credentials.stored'),
    false: i18n.instant('paymentGateways.credentials.none'),
  };
}

/** A gateway already configured for this store; its provider cannot be reused. */
export function takenProviders(
  gateways: readonly PaymentGateway[],
): readonly PaymentGatewayProvider[] {
  return gateways
    .map((gateway) => gateway.provider)
    .filter((provider): provider is PaymentGatewayProvider => provider !== null);
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

export function refundColumns(
  i18n: I18nService,
  locale: string,
  /** Row → currency code; the payload carries only `currency_id`. */
  currency: (row: Refund) => string | undefined = () => undefined,
): readonly DataTableColumn<Refund>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
      reference: (row) => ({ type: 'refund' as const, id: row.id }),
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('refunds.columns.order'),
      cell: (row) => (row.order_number || `#${row.order_id}`),
    },
    {
      key: 'amount',
      header: i18n.instant('refunds.columns.amount'),
      align: 'end',
      cell: (row) => formatMoney(row.amount, locale, currency(row), dash),
    },
    { key: 'status', header: i18n.instant('refunds.columns.status') },
    {
      key: 'destination',
      header: i18n.instant('refunds.columns.destination'),
      cell: (row) => row.destination_label ?? dash,
    },
    {
      key: 'settlement',
      header: i18n.instant('refunds.columns.settlement'),
      cell: (row) => row.settlement_reference ?? dash,
    },
    {
      key: 'reason',
      header: i18n.instant('refunds.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('refunds.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * The lines of one refund, for `app-data-table`.
 *
 * Money stays the decimal string the API sent; `formatMoney` only groups
 * digits for display and appends the currency code resolved from the parent
 * refund's `currency_id`.
 */
export function refundItemColumns(
  i18n: I18nService,
  locale: string,
  currency: () => string | undefined = () => undefined,
): readonly DataTableColumn<RefundItem>[] {
  const dash = i18n.instant('payments.emptyValue');

  return [
    {
      reference: (row) => ({ type: 'product', id: row.product_id }),
      key: 'order_item_id',
      header: i18n.instant('refunds.items.orderItem'),
      cell: (row) => (row.product_name || row.sku || `#${row.order_item_id}`),
    },
    {
      key: 'quantity',
      header: i18n.instant('refunds.items.quantity'),
      align: 'end',
      cell: (row) => row.quantity ?? dash,
    },
    {
      key: 'amount',
      header: i18n.instant('refunds.items.amount'),
      align: 'end',
      cell: (row) => formatMoney(row.amount, locale, currency(), dash),
    },
    {
      key: 'tax_amount',
      header: i18n.instant('refunds.items.tax'),
      align: 'end',
      cell: (row) => formatMoney(row.tax_amount, locale, currency(), dash),
    },
  ];
}

export function refundFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('refunds.filters.status'),
      options: RefundStatusValues.map((value) => ({
        label: i18n.instant(`refunds.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * `manual_pending` is the only status that needs a human, so it is the only one
 * that prompts.
 */
export function refundStatusVariant(status: RefundStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [RefundStatus.SUCCEEDED],
    negative: [RefundStatus.FAILED],
    pending: [RefundStatus.MANUAL_PENDING, RefundStatus.PENDING],
  });
}

export function refundStatusLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    RefundStatusValues.map((value) => [value, i18n.instant(`refunds.statuses.${value}`)]),
  );
}
