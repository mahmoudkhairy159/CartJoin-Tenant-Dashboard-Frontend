import { OrderPaymentStatus, OrderPaymentStatusValues } from '@domain/enums/order-payment-status';
import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import { ShippingStatus, ShippingStatusValues } from '@domain/enums/shipping-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `OrderController::index` forwards the **whole query string** into
 * `OrderFilter`, so every method that class implements is reachable:
 * `search, status, paymentStatus, shippingStatus, tenantId, userId, currencyId,
 * couponId, vendorId, amountRange, dateRange`.
 *
 * `tenantId` is overwritten server-side with the acting store, so sending one
 * would be both pointless and against the rule. `amountRange` and `dateRange`
 * are pairs with no shared control. That leaves the six below, of which three
 * are rendered — `userId`, `vendorId` and `couponId` are relationship-scope
 * keys, used when this list is embedded on a customer or vendor page rather
 * than picked from a toolbar.
 *
 * **Nothing is sortable.** `listForTenant` paginates the filtered query and
 * never reads `sortBy` or `sortDirection`.
 */
export interface OrderFilters {
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingStatus: ShippingStatus;
  /** Relationship-scope keys; no toolbar control. */
  userId: number;
  vendorId: number;
  couponId: number;
}

export const ORDER_FILTER_SPEC: FilterSpec<OrderFilters> = {
  status: enumQueryValue(OrderStatusValues),
  paymentStatus: enumQueryValue(OrderPaymentStatusValues),
  shippingStatus: enumQueryValue(ShippingStatusValues),
  userId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  couponId: positiveIntegerQueryValue,
};

export type OrderPageQuery = ListQuery<OrderFilters>;
