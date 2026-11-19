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
  FilterSpec,
  ListQuery,
  enumQueryValue,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The payment and refund indexes forward the whole query string into their
 * filter classes; the gateway index uses a hand-written whitelist
 * (`search, provider, isActive`).
 *
 * `orderId` is a relationship-scope key on both payments and refunds, used when
 * the list is embedded on an order page rather than picked from a toolbar.
 *
 * **Nothing is sortable** on any of the three.
 */

export interface PaymentFilters {
  status: PaymentPaymentStatus;
  provider: PaymentGatewayProvider;
  /** Relationship-scope key; no toolbar control. */
  orderId: number;
  /** Exact payment selection when linked from a finance case. */
  paymentId: number;
}

export const PAYMENT_FILTER_SPEC: FilterSpec<PaymentFilters> = {
  status: enumQueryValue(PaymentPaymentStatusValues),
  provider: enumQueryValue(PaymentGatewayProviderValues),
  orderId: positiveIntegerQueryValue,
  paymentId: positiveIntegerQueryValue,
};

export type PaymentPageQuery = ListQuery<PaymentFilters>;

export interface PaymentGatewayFilters {
  provider: PaymentGatewayProvider;
  isActive: 0 | 1;
}

export const PAYMENT_GATEWAY_FILTER_SPEC: FilterSpec<PaymentGatewayFilters> = {
  provider: enumQueryValue(PaymentGatewayProviderValues),
  isActive: zeroOrOneQueryValue,
};

export type PaymentGatewayPageQuery = ListQuery<PaymentGatewayFilters>;

export interface RefundFilters {
  status: RefundStatus;
  /** Relationship-scope key; no toolbar control. */
  orderId: number;
}

export const REFUND_FILTER_SPEC: FilterSpec<RefundFilters> = {
  status: intEnumQueryValue(RefundStatusValues),
  orderId: positiveIntegerQueryValue,
};

export type RefundPageQuery = ListQuery<RefundFilters>;
