import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';

/**
 * Orders placed with this store.
 *
 * **Every total is a decimal string.** `OrderResource` passes the column
 * through untouched, so `subtotal`, `grand_total` and the rest arrive exactly
 * as stored. Render them; never `parseFloat` one to add it to another.
 *
 * The three status fields are **string-backed enums**, unlike most of this API:
 * `status`, `payment_status` and `shipping_status` are all `pending`,
 * `confirmed` and so on, not integers.
 */

/** One line of an order, snapshotted at checkout. */
export interface OrderItem {
  id: number;
  order_id: number;
  variant_id: number | null;
  product_id: number | null;
  /** A snapshot. The product may since have been renamed or deleted. */
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  unit_price: string;
  unit_discount: string;
  tax_amount: string;
  quantity: number;
  line_total: string;
  image_url: string | null;
}

/**
 * A shipping or billing address, snapshotted at checkout.
 *
 * Country, state and city are **plain strings here**, not the ids the rest of
 * the API uses — the order keeps what the customer typed rather than a
 * reference that could later move.
 */
export interface OrderAddress {
  id: number;
  type: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
}

/**
 * One row of the status history. Not wrapped in a resource — the controller
 * loads the relation and the resource emits it raw, so this is the model's
 * shape rather than a projection of it.
 */
export interface OrderStatusHistoryEntry {
  id: number;
  order_id?: number;
  tenant_id?: number;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  comment: string | null;
  changed_by_id: number | null;
  /** A PHP class name, not the snake-cased morph alias used elsewhere. */
  changed_by_type: string | null;
  created_at: string | null;
}

/** Also emitted raw, for the same reason as the history. */
export interface OrderNote {
  id: number;
  order_id?: number;
  body: string;
  is_internal: boolean | 0 | 1;
  created_by_id?: number | null;
  created_by_type?: string | null;
  created_at: string | null;
}

export interface OrderCustomerSummary {
  id: number | null;
  name: string | null;
  email: string | null;
  phone: string | null;
}

export interface OrderVendorSummary {
  id: number;
  name: string | null;
  slug: string | null;
}

export interface Order {
  wallet_settlement_attempts?: number;
  wallet_settlement_error?: string | null;
  gift_card_settlement_attempts?: number | null;
  gift_card_settlement_blocked_at?: string | null;
  gift_card_settlement_retry_at?: string | null;
  gift_card_settlement_error?: string | null;
  wallet_settlement_blocked_at?: string | null;
  wallet_settlement_retry_at?: string | null;
  can_cancel?: boolean;
  settlement_review_at?: string | null;
  is_guest_checkout?: boolean;
  id: number;
  tenant_id: number;
  user_id: number | null;
  vendor_id: number | null;
  vendor?: OrderVendorSummary | null;
  order_number: string;
  status: OrderStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  payment_status: OrderPaymentStatus | null;
  shipping_status: ShippingStatus | null;

  // Money, all decimal strings.
  subtotal: string;
  discount_total: string;
  coupon_discount: string;
  coupon_code: string | null;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
  /** What is actually owed after gift card and wallet credit. */
  payable_total: string;
  gift_card_total: string;
  is_gift_card_purchase?: boolean;
  wallet_total: string;
  external_payment_due: string;

  currency_id: number | null;
  placed_at: string | null;
  user?: OrderCustomerSummary;
  /** Loaded for order detail. */
  items?: OrderItem[];
  /** Show only. */
  addresses?: OrderAddress[];
  effective_shipping_address?: Omit<OrderAddress, 'id' | 'type'> | null;
  status_history?: OrderStatusHistoryEntry[];
  /** Show only. */
  /** Older tenant API responses may return the legacy note as a string. */
  notes?: OrderNote[] | string | null;
  legacy_note?: string | null;
  invoice_id: number | null;
  /** Only present when the invoice relation was loaded. */
  invoice_number?: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** Compact projection returned by `GET /orders`. */
export type OrderListItem = Pick<
  Order,
  | 'id'
  | 'user_id'
  | 'order_number'
  | 'status'
  | 'payment_status'
  | 'shipping_status'
  | 'grand_total'
  | 'currency_id'
  | 'placed_at'
  | 'invoice_id'
  | 'created_at'
> & {
  user?: Pick<OrderCustomerSummary, 'id' | 'name'> | null;
  currency?: { code: string } | null;
};

/**
 * Actions available through the generic staff status endpoint.
 * Shipped and delivered are applied only by the physical fulfillment receipt port
 * after sealed parcel coverage and financial readiness. Vendors also cannot cancel
 * at processing or review customer refunds. The server remains authoritative.
 */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  [OrderStatus.PROCESSING]: [OrderStatus.CANCELLED],
  [OrderStatus.SHIPPED]: [],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUND_REQUESTED],
  [OrderStatus.REFUND_REQUESTED]: [OrderStatus.REFUNDED, OrderStatus.CONFIRMED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REFUNDED]: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return (ORDER_TRANSITIONS[from] ?? []).includes(to);
}

/** Final lifecycle states, independent of which generic actions a role may perform. */
export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === OrderStatus.CANCELLED || status === OrderStatus.REFUNDED;
}

/**
 * `PUT /orders/{id}/status`.
 *
 * `status` is the string value, not an integer. `comment` lands on the history
 * row as the reason for the change.
 */
export interface OrderStatusPayload {
  status: OrderStatus;
  comment?: string | null;
}

/**
 * `POST /orders/{id}/cancel`.
 *
 * A separate route with its own permission key, though it runs through the same
 * state machine — so cancelling is only possible from pending, confirmed or
 * processing. The field is `reason`, not `comment`, and it lands in the same
 * place on the history row.
 */
export interface OrderCancelPayload {
  reason?: string;
}

/** `POST /orders/{id}/notes`. Internal by default, per the controller. */
export interface OrderNotePayload {
  body: string;
  is_internal?: boolean;
}
