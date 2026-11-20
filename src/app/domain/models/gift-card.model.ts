import { GiftCardApprovalStatus } from '@domain/enums/gift-card-approval-status';
import { GiftCardPolicyStatus } from '@domain/enums/gift-card-policy-status';
import { GiftCardStatus } from '@domain/enums/gift-card-status';
import { GiftCardType } from '@domain/enums/gift-card-type';

/**
 * Gift cards — `Modules/GiftCard`.
 *
 * The module is unusual in four ways that shape every screen here:
 *
 * - **A card is addressed by `public_id`, a UUID** — the route is
 *   `whereUuid('publicId')` and the resource never exposes a numeric id. There
 *   is no `/gift-cards/{id}` to fall back on.
 * - **The code is masked and can never be read back.** `masked_code` is all
 *   the API returns; the full code goes to the recipient, not to the operator.
 * - **Every enum arrives twice**: `status` / `status_id`, `type` /
 *   `type_id`. The bare name is `strtolower($case->name)` and the `_id` is the
 *   backing int. This client reads the **`_id` fields**, because those are
 *   what the generated enums describe; the string is carried for display only
 *   when an unknown value arrives.
 * - **Only compensatory cards can be issued here.** `POST /gift-cards` calls
 *   `issueCompensatory` — a purchased card is created by checkout, never by a
 *   store operator.
 *
 * Every amount is `DECIMAL` and stays a **string** end to end (hard rule 5).
 */

export interface GiftCard {
  /** A UUID. Every route that names a card uses this, not a numeric id. */
  public_id: string;
  /** `strtolower` of the enum case name — display fallback only. */
  type: string | null;
  type_id: GiftCardType | null;
  /** All the API ever returns of the code. The full value is unrecoverable. */
  masked_code: string | null;
  initial_balance: string;
  current_balance: string;
  currency_id: number;
  status: string | null;
  status_id: GiftCardStatus | null;
  owner_user_id: number | null;
  owner_name?: string | null;
  created_at: string | null;
}

/**
 * `IssueGiftCardRequest`.
 *
 * `amount` is `decimal:0,2|gt:0`, and `idempotency_key` is **required** —
 * issuing credit is a money movement, so the server needs to recognise a retry
 * rather than issuing a second card.
 *
 * `reason` is required and capped at 500 characters: a compensatory card is an
 * audited write-off, not a silent credit.
 */
export interface GiftCardIssuePayload {
  amount: string;
  currency_id: number;
  reason: string;
  idempotency_key?: string;
  owner_user_id?: number | null;
  recipient_email?: string | null;
  recipient_name?: string | null;
  gift_message?: string | null;
}

/**
 * `AdjustGiftCardRequest`.
 *
 * `amount` is `decimal:0,2|not_in:0,0.00` — **signed**, so a negative value
 * claws credit back and zero is refused outright. That is the one field on
 * this surface where a leading `-` is meaningful.
 */
export interface GiftCardAdjustPayload {
  amount: string;
  reason: string;
  idempotency_key?: string;
}

/** `decimal:0,2` — up to two places. Adjustments may lead with a sign. */
export const GIFT_CARD_AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
export const GIFT_CARD_ADJUSTMENT_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/** `max:500` on both `reason` fields. */
export const GIFT_CARD_REASON_MAX_LENGTH = 500;

/**
 * Whether suspend/cancel are worth offering.
 *
 * The service refuses a transition from a terminal state, so a depleted,
 * expired or already-cancelled card is not a candidate. A hint for the
 * buttons — the server decides.
 */
export const TERMINAL_GIFT_CARD_STATUSES: readonly GiftCardStatus[] = [
  GiftCardStatus.EXPIRED,
  GiftCardStatus.CANCELLED,
];

export function isTerminalGiftCardStatus(status: GiftCardStatus | null): boolean {
  return status !== null && TERMINAL_GIFT_CARD_STATUSES.includes(status);
}

export function canSuspendGiftCard(status: GiftCardStatus | null): boolean {
  return status === GiftCardStatus.ACTIVE || status === GiftCardStatus.DEPLETED;
}

export function canResumeGiftCard(status: GiftCardStatus | null): boolean {
  return status === GiftCardStatus.SUSPENDED;
}

export function canCancelGiftCard(status: GiftCardStatus | null): boolean {
  return status !== null && !isTerminalGiftCardStatus(status);
}

// ---------------------------------------------------------------------------
// Policies
// ---------------------------------------------------------------------------

/** The two policy documents, one per card type. The route is `whereIn`-gated. */
export const GIFT_CARD_POLICY_TYPES = ['purchased', 'compensatory'] as const;

export type GiftCardPolicyType = (typeof GIFT_CARD_POLICY_TYPES)[number];

/**
 * `GiftCardPolicyResource`.
 *
 * The booleans are cast by the resource but the **request wants `0 | 1`
 * integers** (`integer|in:0,1`), so the form converts on the way out. Sending
 * `true` is a 422.
 */
export interface GiftCardPolicy {
  card_type: string | null;
  card_type_id: GiftCardType | null;
  /** Fixed amounts offered to a buyer; `max:20` entries, each `> 0`. */
  denominations: readonly string[];
  minimum_amount: string | null;
  maximum_amount: string | null;
  approval_threshold?: string | null;
  expiry_days: number | null;
  purchase_refundable: boolean;
  stacking_enabled: boolean;
  maximum_cards_per_order: number;
  reservation_ttl_minutes: number;
  notify_on_issue: boolean;
  notify_on_redemption: boolean;
  notify_before_expiry: boolean;
  status: string | null;
  status_id: GiftCardPolicyStatus | null;
  updated_at: string | null;
}

/**
 * Every field is `sometimes`, so a partial payload really is partial — but the
 * policy form sends the complete document, because a half-saved policy is
 * harder to reason about than a full one.
 *
 * `maximum_amount` is `gte:minimum_amount` and `reservation_ttl_minutes` is
 * `between:5,1440`; both are mirrored client-side so the 422 is avoidable.
 */
export interface GiftCardPolicyPayload {
  denominations?: readonly string[] | null;
  minimum_amount?: string;
  maximum_amount?: string;
  approval_threshold?: string | null;
  expiry_days?: number | null;
  purchase_refundable?: 0 | 1;
  stacking_enabled?: 0 | 1;
  notify_on_issue?: 0 | 1;
  notify_on_redemption?: 0 | 1;
  notify_before_expiry?: 0 | 1;
  maximum_cards_per_order?: number;
  reservation_ttl_minutes?: number;
  status?: GiftCardPolicyStatus;
}

export const GIFT_CARD_POLICY_LIMITS = {
  maxDenominations: 20,
  minCardsPerOrder: 1,
  maxCardsPerOrder: 20,
  minReservationMinutes: 5,
  maxReservationMinutes: 1440,
} as const;

// ---------------------------------------------------------------------------
// Liability
// ---------------------------------------------------------------------------

/** The four buckets `GiftCardLiabilityService::agingTotals` reports. */
export interface GiftCardAging {
  '0_30': string;
  '31_90': string;
  '91_365': string;
  over_365: string;
}

/**
 * One currency's outstanding gift-card liability.
 *
 * Every money field is a decimal **string**. `available` is
 * `outstanding - reserved`, computed server-side with `bcsub` — never
 * recomputed here, because that would mean floating-point arithmetic on money.
 */
export interface GiftCardLiabilityRow {
  currency_id: number;
  cards: number;
  issued: string;
  outstanding: string;
  reserved: string;
  available: string;
  redeemed: string;
  restored: string;
  expired: string;
  cancelled: string;
  aging: GiftCardAging;
}

/** The ordered aging buckets, for rendering. */
export const GIFT_CARD_AGING_BUCKETS = ['0_30', '31_90', '91_365', 'over_365'] as const;


export interface GiftCardStaffApproval {
  public_id: string;
  card_public_id?: string | null;
  action: string;
  status: string;
  status_id: GiftCardApprovalStatus;
  amount: string;
  currency_id: number;
  reason: string;
  review_reason: string | null;
  requested_by_id: number;
  reviewed_by_id: number | null;
  reviewed_at: string | null;
  created_at: string | null;
}

export interface GiftCardApprovalOutcome {
  approval_required: true;
  approval: GiftCardStaffApproval;
}

export type GiftCardStaffWriteResult = GiftCard | GiftCardApprovalOutcome;

export function isGiftCardApprovalOutcome(
  result: GiftCardStaffWriteResult | undefined,
): result is GiftCardApprovalOutcome {
  return result !== undefined && 'approval_required' in result;
}
