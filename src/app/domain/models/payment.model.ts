import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundStatus } from '@domain/enums/refund-status';
import { normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';

/**
 * Money in and money back: payments taken against orders, the gateways that
 * take them, and refunds that send money the other way.
 *
 * **Every amount is a decimal string**, including the ones the refund preview
 * computes. Nothing here is summed client-side.
 */

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/**
 * `PaymentResource` — one payment against one order.
 *
 * ⚠️ The tenant controller returns the **`Admin`** resource class for this
 * resource, which is why the shape carries `tenant_id`.
 *
 * The store cannot create or edit a payment. What it can do is approve or
 * reject a **manual capture** — a bank transfer whose proof of payment a human
 * has to look at.
 */
export interface Payment {
  id: number;
  tenant_id: number;
  order_id: number | null;
  payment_intent_id: number | null;
  provider: PaymentGatewayProvider | string | null;
  provider_transaction_id: string | null;
  amount: string;
  order_payment?: {
    scope: 'direct_order' | 'allocated_invoice' | 'shared_invoice';
    invoice_total?: string | null;
    invoice_amount: string | null;
    order_amount: string | null;
  };
  currency_id: number | null;
  currency?: { id: number; name: string | null; code: string | null; symbol: string | null } | null;
  status: PaymentPaymentStatus | string | null;
  refunded_amount: string;
  paid_at: string | null;
  refunded_at: string | null;
  metadata: Record<string, unknown> | null;
  /**
   * Whether a proof file exists. **The path itself is hidden on the model and
   * never serialized**, so the only way to see the proof is to stream
   * `GET /payments/{id}/proof`.
   */
  has_proof: boolean;
  /** Eager-loaded on the index only. */
  order?: { id: number; order_number: string | null; user_id: number | null } | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `POST /payments/{id}/approve` takes no body at all.
 */
export type PaymentApprovePayload = Record<string, never>;

/**
 * ⚠️ `PaymentStatus` gains an `expired` case (code 8) in a backend change this
 * checkout is written against but the generated enum has not absorbed yet —
 * the generator runs against the backend repo, and regenerating from the
 * current copy would emit the same seven values. The wire value is therefore
 * named here, once, until `bun run gen:types` picks the new case up; every
 * consumer imports this constant rather than repeating the literal.
 */
export const PAYMENT_STATUS_EXPIRED = 'expired' satisfies string;

/** `POST /payments/{id}/reject`. The reason is required. */
export interface PaymentRejectPayload {
  reason: string;
}

// ---------------------------------------------------------------------------
// Gateways
// ---------------------------------------------------------------------------

/**
 * `PaymentGatewayResource` — how the store takes money.
 *
 * ⚠️ **`config` is write-only.** Credentials go up and never come back; the
 * resource exposes only `has_config`, a boolean saying whether anything is
 * stored. A form must therefore treat an empty config as "leave it alone",
 * never as "clear it".
 */
export interface PaymentGateway {
  id: number;
  provider: PaymentGatewayProvider | null;
  /** Resolved server-side in the request's locale. */
  provider_label: string | null;
  label: string;
  is_active: boolean;
  /** True when credentials are stored. The values are never returned. */
  has_config: boolean;
  sort_order: number | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StorePaymentGatewayRequest`.
 *
 * Two rules the form has to respect:
 *
 * - **One gateway per provider per store.** A second one for the same provider
 *   is a 422 raised in `withValidator`, not a database error.
 * - **`system_credit` is not selectable.** It is never persisted as a gateway
 *   row, so it is excluded from the picker — see `SELECTABLE_GATEWAY_PROVIDERS`.
 */
export interface PaymentGatewayCreatePayload {
  provider: PaymentGatewayProvider;
  label: string;
  is_active: boolean;
  /** Free-form credentials. Every value must be a string. */
  config?: Record<string, string | null> | null;
  sort_order?: number | null;
}

/**
 * `UpdatePaymentGatewayRequest`.
 *
 * ⚠️ **The provider is immutable.** Sending one at all — even the current
 * value — adds a validation error in `withValidator`, so it must be omitted
 * entirely rather than resent unchanged.
 */
export interface PaymentGatewayUpdatePayload {
  label?: string;
  is_active?: boolean;
  config?: Record<string, string | null> | null;
  sort_order?: number | null;
}

/**
 * What a store may actually configure.
 *
 * `PaymentGatewayProvider::selectableValues()` filters out `system_credit`,
 * which exists as a payment provider but is never a configurable gateway.
 */
export const SELECTABLE_GATEWAY_PROVIDERS: readonly PaymentGatewayProvider[] = [
  PaymentGatewayProvider.COD,
  PaymentGatewayProvider.BANK_TRANSFER,
  PaymentGatewayProvider.PAYMOB,
];

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

export interface RefundItem {
  order_item_id: number;
  product_id?: number | null;
  product_name?: string | null;
  sku?: string | null;
  quantity: number | null;
  amount: string;
  tax_amount: string;
}

/** An actor reference, as the refund resource shapes them. */
export interface RefundActor {
  type: string | null;
  id: number | null;
}

export interface RefundStatusHistoryEntry {
  from_status: RefundStatus | null;
  to_status: RefundStatus | null;
  comment: string | null;
  changed_by: RefundActor | null;
  created_at: string | null;
}

/**
 * `RefundResource` — one refund **leg**.
 *
 * A single refund request can produce several of these: the money may have come
 * in through more than one payment, and each source gets its own leg. That is
 * why `POST /orders/{id}/refunds` answers with an array.
 */
export interface Refund {
  wallet_ledger_public_id?: string | null;
  funding_rail?: number | null;
  gift_card_destinations?: readonly {
    card_public_id: string;
    masked_code: string;
    amount: string;
    kind: 'original_gift_card' | 'replacement_gift_card';
  }[];
  id: number;
  tenant_id: number;
  order_id: number;
  payment_id: number | null;
  order_number?: string | null;
  payment_reference?: string | null;
  amount: string;
  currency_id: number | null;
  status: RefundStatus | null;
  status_label: string | null;
  destination: RefundDestination | null;
  destination_label: string | null;
  reason: string | null;
  provider_refund_id: string | null;
  /** What the operator typed when confirming a manual settlement. */
  settlement_reference?: string | null;
  /** Whether a settlement proof file (pdf/jpg/png) is on record. */
  has_settlement_proof?: boolean;
  /** When a gateway check confirmed the transfer never executed. */
  verified_non_execution_at?: string | null;
  initiated_by: RefundActor | null;
  settled_at: string | null;
  settled_by: RefundActor | null;
  failure_reason: string | null;
  withdrawn_at: string | null;
  withdrawn_by: RefundActor | null;
  /** Loaded on show. */
  items?: RefundItem[];
  status_history?: RefundStatusHistoryEntry[];
  created_at: string | null;
  updated_at: string | null;
}

/** One line of the refund preview: what is still refundable on an order item. */
export interface RefundPreviewLine {
  order_item_id: number;
  refundable_balance: string;
  refundable_quantity: number | null;
  tax_ratio: string;
}

/**
 * One leg the refund would be split into.
 *
 * `settles_manually` is the one to read: a leg that settles manually lands in
 * `manual_pending` and waits for someone to confirm the money actually moved.
 */
export interface RefundPreviewLeg {
  funding_rail: number;
  destination: number;
  payment_id: number | null;
  amount: string;
  kind: string;
  settles_manually: boolean;
  provider: string | null;
}

/**
 * `POST /orders/{id}/refunds/preview` — what would happen, without doing it.
 *
 * Gated on `refunds.show`, not `refunds.create`, so a role that can look but
 * not act can still see what a refund would cost.
 */
export interface RefundPreview {
  total_refundable: string;
  requested_amount: string;
  lines: RefundPreviewLine[];
  legs: RefundPreviewLeg[];
}

/** A line of a refund request: which order item, and optionally how many. */
export interface RefundRequestLine {
  order_item_id: number;
  quantity?: number | null;
}

/** `POST /orders/{id}/refunds/preview`. */
export interface RefundPreviewPayload {
  method?: RefundMethod;
  lines: readonly RefundRequestLine[];
  /** A decimal string. Zero is rejected by the regex, not just by `min`. */
  amount: string;
}

/**
 * `POST /orders/{id}/refunds`.
 *
 * **Send an `idempotency_key`.** A retried or double-submitted request carrying
 * the same key returns the original legs instead of allocating a second refund.
 * Without one, a double click can refund twice.
 *
 * `method` is a bare string — `gateway` or `wallet` — not one of the generated
 * enums. Picking a method the store has not enabled answers **503**.
 */
export interface RefundCreatePayload {
  lines: readonly RefundRequestLine[];
  amount: string;
  method?: RefundMethod;
  reason?: string | null;
  idempotency_key?: string;
}

/** `in:gateway,wallet` — a validation list, with no enum behind it. */
export const RefundMethods = {
  GATEWAY: 'gateway',
  WALLET: 'wallet',
} as const;

export type RefundMethod = (typeof RefundMethods)[keyof typeof RefundMethods];

export const RefundMethodValues: readonly RefundMethod[] = Object.values(RefundMethods);

/**
 * `POST /refunds/{id}/settle`.
 *
 * ⚠️ **The settlement reference is required** (max 255) — it is what ties the
 * manual payout to a bank/gateway receipt. The optional `proof` file
 * (pdf/jpg/png, ≤5 MB) turns the request into `multipart/form-data`.
 */
export interface RefundSettlePayload {
  settlement_reference: string;
  proof?: File | null;
  comment?: string | null;
}

/** `POST /refunds/{id}/withdraw`. The reason is required. */
export interface RefundWithdrawPayload {
  reason: string;
}

/**
 * Settling and withdrawing both require the refund to be in `manual_pending`.
 *
 * The service locks the row and re-checks, so a refund the gateway settled in
 * the meantime is rejected rather than double-counted. The dashboard offers the
 * two actions only from that status for the same reason.
 */
export function canSettleOrWithdraw(status: RefundStatus | null): boolean {
  return status === RefundStatus.MANUAL_PENDING;
}

/**
 * A `pending` online leg younger than this is still inside the gateway's own
 * processing window, so a verify click would answer "still pending" and teach
 * the operator nothing. The contract only makes the check worth offering once
 * the leg has been sitting for two minutes.
 */
export const REFUND_VERIFY_MIN_AGE_MS = 2 * 60 * 1000;

/**
 * `POST /refunds/{id}/verify` — ask the gateway to re-check a **pending**
 * online refund that has been sitting for at least
 * {@link REFUND_VERIFY_MIN_AGE_MS}. Answers with the refund, possibly in a new
 * status.
 *
 * The age is measured from the leg's `created_at`, parsed as a backend UTC
 * instant (the same normalization the date pipe applies). A missing or
 * unparseable timestamp keeps the action hidden: without a verifiable age the
 * conservative answer is "not yet".
 */
export function canVerifyRefund(refund: Pick<Refund, 'status' | 'created_at'>): boolean {
  if (refund.status !== RefundStatus.PENDING) {
    return false;
  }
  const createdAt = parseBackendInstant(refund.created_at);
  return createdAt !== null && Date.now() - createdAt >= REFUND_VERIFY_MIN_AGE_MS;
}

/** Backend UTC timestamp → epoch ms; `null` when absent or unparseable. */
function parseBackendInstant(value: string | null): number | null {
  if (value === null || value.trim() === '') {
    return null;
  }
  const time = new Date(normalizeBackendUtc(value)).getTime();
  return Number.isFinite(time) ? time : null;
}
