import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';

/**
 * Returns: a customer sends goods back, the store inspects them, and then
 * restocks, refunds, or both.
 *
 * Unlike orders, **the store never sets a return's status directly**. Each step
 * is its own route with its own permission key, and the status is a consequence
 * of the step rather than an argument to it — `UpdateReturnRequest` even marks
 * `status` as `prohibited`, so sending one is a 422.
 */

/** One line of a return. */
export interface ReturnItem {
  stock_disposition?: 'pending' | 'restocked' | 'not_restocked';
  quantity_to_restock?: number;
  restock_location_id?: number | null;
  id: number;
  order_item_id: number;
  product_id?: number | null;
  product_name?: string | null;
  sku?: string | null;
  variant_id: number | null;
  quantity_requested: number;
  /** Null until the goods are inspected on the mark-received step. */
  quantity_received: number | null;
  condition: ReturnItemCondition | null;
  condition_label: string | null;
  /** Whether this line goes back into stock. Decided at inspection. */
  restock: boolean | 0 | 1 | null;
  /** Advisory only, set by the vendor. The store still decides. */
  vendor_recommendation: VendorReturnRecommendation | null;
  vendor_recommendation_label: string | null;
  inspection_notes: string | null;
  inspected_at: string | null;
  restocked_at: string | null;
}

/** How the goods came back. Read-only on this surface. */
export interface ReturnShipment {
  id: number;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipped_at: string | null;
  received_at: string | null;
  missing_at?: string | null;
}

/**
 * One step in the return's life. Both ends carry a resolved label, so no
 * client-side status map is needed to render the timeline.
 */
export interface ReturnStatusHistoryEntry {
  id: number;
  from_status: ReturnStatus | null;
  from_status_label: string | null;
  to_status: ReturnStatus | null;
  to_status_label: string | null;
  comment: string | null;
  changed_by_type: string | null;
  changed_by_id: number | null;
  created_at: string | null;
}

export interface OrderReturn {
  can_cancel?: boolean;
  can_restock?: boolean;
  receipt_complete?: boolean;
  reconciled_refund_command_id?: number | null;
  cancelled_at?: string | null;
  expires_at?: string | null;
  id: number;
  tenant_id: number;
  order_id: number;
  user_id: number | null;
  order_number?: string | null;
  user_name?: string | null;
  return_number: string;
  status: ReturnStatus | null;
  status_label: string | null;
  /** Why the customer sent it back, in their words. */
  reason: string | null;
  /** The store's own notes. The only field `update` accepts. */
  notes: string | null;
  requested_refund_method?: ReturnRefundMethod | null;
  refund_method: ReturnRefundMethod | null;
  refund_method_label: string | null;
  refund_progress?: 'pending' | 'partial' | 'attention' | 'settled' | null;
  can_exchange?: boolean;
  replacement_order?: {
    id: number;
    order_number: string;
    status: string;
    shipping_status: string;
  } | null;
  approved_by_type: string | null;
  approved_by_id: number | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  received_at: string | null;
  restocked_at: string | null;
  refunded_at: string | null;
  /** Loaded on show only; the index carries none of the three. */
  items?: ReturnItem[];
  shipments?: ReturnShipment[];
  status_history?: ReturnStatusHistoryEntry[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `ReturnStatus::transitions()`, mirrored so the dashboard offers only steps
 * that can succeed.
 *
 * ```
 * pending   → approved, rejected
 * approved  → received
 * received  → restocked, refunded, exchanged
 * restocked → refunded, exchanged
 * ```
 *
 * `rejected`, `refunded` and `exchanged` are terminal.
 *
 * The `received → refunded` edge exists for the write-off case: when nothing in
 * a received return qualifies for restocking, there is no restocked state to
 * pass through, and without that edge the return could never be refunded.
 */
export const RETURN_TRANSITIONS: Readonly<Record<ReturnStatus, readonly ReturnStatus[]>> = {
  [ReturnStatus.PENDING]: [ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED, ReturnStatus.EXPIRED],
  [ReturnStatus.APPROVED]: [ReturnStatus.RECEIVED, ReturnStatus.CANCELLED, ReturnStatus.EXPIRED],
  [ReturnStatus.RECEIVED]: [ReturnStatus.RESTOCKED, ReturnStatus.REFUNDED, ReturnStatus.EXCHANGED],
  [ReturnStatus.RESTOCKED]: [ReturnStatus.REFUNDED, ReturnStatus.EXCHANGED],
  [ReturnStatus.REJECTED]: [],
  [ReturnStatus.REFUNDED]: [],
  [ReturnStatus.EXCHANGED]: [],
  [ReturnStatus.CANCELLED]: [],
  [ReturnStatus.EXPIRED]: [],
};

export function canTransitionReturn(from: ReturnStatus, to: ReturnStatus): boolean {
  return (RETURN_TRANSITIONS[from] ?? []).includes(to);
}

export function isTerminalReturnStatus(status: ReturnStatus): boolean {
  return (RETURN_TRANSITIONS[status] ?? []).length === 0;
}

/**
 * `PUT /returns/{id}`.
 *
 * ⚠️ **Notes and nothing else.** `status` is declared `prohibited`, so a
 * payload carrying one is rejected outright rather than ignored — the status
 * moves through the dedicated step routes.
 */
export interface ReturnUpdatePayload {
  notes?: string | null;
}

/** `POST /returns/{id}/approve`. */
export interface ReturnApprovePayload {
  comment?: string | null;
}

/** `POST /returns/{id}/reject`. The reason is **required**. */
export interface ReturnRejectPayload {
  reason: string;
}

/**
 * `POST /returns/{id}/mark-received` — the inspection step.
 *
 * One entry per line, each recording how many came back, what condition they
 * are in, and whether that line should go back into stock. `return_item_id`
 * must be distinct across the array.
 */
export interface ReturnMarkReceivedPayload {
  request_id?: string;
  shipment_id?: number;
  finalize?: boolean;
  items: readonly {
    return_item_id: number;
    quantity_received: number;
    condition: ReturnItemCondition;
    restock?: boolean;
  }[];
}

/**
 * `POST /returns/{id}/refund`.
 *
 * ⚠️ **The amount is computed server-side and `amount` is `prohibited`** — only
 * the method is chosen here.
 *
 * A method whose feature is not enabled for the store (store credit without a
 * wallet, for instance) answers **503**, not 422. That is an availability
 * problem rather than a validation one, and the screen says so.
 */
export interface ReturnRefundPayload {
  method: ReturnRefundMethod;
}

/**
 * `GET /return-policy`.
 *
 * ⚠️ **Read-only.** The key is `return_policy.manage`, but there is no PUT or
 * POST route — the window can be read and not changed from this dashboard.
 */
export interface ReturnPolicy {
  return_window_days: number | null;
}
