import { PayoutStatus } from '@domain/enums/payout-status';
import { SettlementCadence } from '@domain/enums/settlement-cadence';
import { SettlementStatus } from '@domain/enums/settlement-status';

/**
 * Settlements and payouts — `Modules/SettlementPayout`.
 *
 * What each vendor is owed for a period, and the manual bank transfer that
 * discharges it.
 *
 * Four contract-wide facts shape everything here:
 *
 * - **Money is a decimal string** throughout, including the signed settlement
 *   adjustment amount.
 * - **Each enum is serialised twice** — `status` plus a server-localized
 *   `status_label`. The dashboard renders the generated map.
 * - **Refused transitions are `409`** and the module's exceptions render
 *   themselves, so a conflict arrives with a real status and a message. Their
 *   `errors` block is keyed by a **stable error code**, not by a form field:
 *   `{"settlement.invalid-transition": ["…"]}`.
 * - **Ids are numeric** and every route is `whereNumber`, except settlement
 *   settings, which are addressed by **vendor id**.
 */

// ---------------------------------------------------------------------------
// Settlements
// ---------------------------------------------------------------------------

/**
 * A vendor statement for one period.
 *
 * ⚠️ **The detail carries no lines.** `SettlementController::show` eager-loads
 * `lines` and `payouts`, but `SettlementResource` serialises neither, so the
 * breakdown behind `gross_amount` / `commission_amount` / `net_amount` is not
 * readable from this guard at all. Recorded in
 * `tenant-dashboard-frontend-documentation/backend-patches/`.
 */
export interface Settlement {
  can_approve?: boolean;
  id: number;
  vendor_id: number;
  /**
   * The vendor's translated display name, from an eager-loaded relation.
   * `whenLoaded`, so it is absent on any payload that did not eager-load the
   * vendor (the approve/dispute/generate responses); fall back to the id.
   */
  vendor_name?: string | null;
  /**
   * The `tenant_vendors` association row id — what `/tenant-vendors/:id`
   * takes, unlike `vendor_id`. Resolved by a tenant-scoped subquery on the
   * index and show reads only, so it is absent on the mutation responses and
   * **null** when this store has no association row for the vendor (possible
   * on historical rows). Render the label as plain text when it is missing.
   */
  tenant_vendor_id?: number | null;
  currency_id: number;
  settlement_number: string | null;
  period_start: string | null;
  period_end: string | null;
  gross_amount: string;
  commission_amount: string;
  net_amount: string;
  /** What could not be paid this period and rolls into the next one. */
  carry_forward_amount: string;
  status: SettlementStatus | number | null;
  status_label: string | null;
  /** A hash of the inputs, so a regenerated statement can be shown to match. */
  calculation_hash: string | null;
  closed_at: string | null;
  approved_at: string | null;
  disputed_at: string | null;
  paid_at: string | null;
  approval_note: string | null;
  dispute_reason: string | null;
  failure_reason: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `GenerateSettlementRequest`. `to` must be `after:from`.
 *
 * The window is only a hint: `resolvePeriodForWindow` snaps it to the
 * vendor's configured cadence before generating.
 */
export interface SettlementGeneratePayload {
  vendor_id: number;
  currency_id: number;
  from: string;
  to: string;
}

/**
 * `ApproveSettlementRequest`.
 *
 * ⚠️ Approving answers a **`Payout`**, not the settlement — it is the act that
 * creates one. It is also **idempotent**: a settlement that already has a
 * payout returns that payout unchanged.
 */
export interface SettlementApprovePayload {
  vendor_payout_account_id: number;
  note?: string | null;
}

export interface SettlementDisputePayload {
  reason: string;
}

/**
 * `AdjustSettlementRequest`.
 *
 * A correction posts in a future period for the source statement's vendor
 * and currency. The response identifies the new adjustment.
 */
export interface SettlementAdjustPayload {
  idempotency_key: string;
  /** Signed, `not_in:0`. */
  amount: string;
  reason: string;
}

export const SETTLEMENT_REASON_MIN_LENGTH = 3;
export const SETTLEMENT_REASON_MAX_LENGTH = 2000;
export const SETTLEMENT_MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;
export const SETTLEMENT_SIGNED_MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/**
 * The settlement state machine, mirrored from `SettlementPayoutService`.
 *
 * Approval additionally requires a **positive** net amount —
 * `assertApprovalEligible` refuses a zero or negative statement, because
 * there would be nothing to transfer.
 */
export function canApproveSettlement(
  status: number | null,
  netAmount: string | undefined,
): boolean {
  return status === SettlementStatus.CLOSED && isPositiveAmount(netAmount);
}

export function canDisputeSettlement(status: number | null): boolean {
  return status === SettlementStatus.CLOSED;
}

export function canResolveSettlementDispute(status: number | null): boolean {
  return status === SettlementStatus.DISPUTED;
}

/** Whether a decimal string is greater than zero, without `parseFloat`. */
export function isPositiveAmount(amount: string | undefined): boolean {
  if (amount === undefined) {
    return false;
  }
  const trimmed = amount.trim();
  if (trimmed.startsWith('-')) {
    return false;
  }
  return /[1-9]/.test(trimmed);
}

// ---------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------

/**
 * A manual bank transfer discharging one settlement.
 *
 * `destination_snapshot` is a **masked, immutable** copy of the payout account
 * taken when the payout was created — never raw credentials, and never
 * re-read from the account afterwards.
 */
export interface Payout {
  can_process?: boolean;
  id: number;
  vendor_id: number;
  /**
   * The vendor's translated display name, from an eager-loaded relation.
   * `whenLoaded`, so it is absent on the lifecycle-transition responses that
   * do not eager-load the vendor; fall back to the id.
   */
  vendor_name?: string | null;
  /**
   * The `tenant_vendors` association row id — what `/tenant-vendors/:id`
   * takes, unlike `vendor_id`. Resolved by a tenant-scoped subquery on the
   * index and show reads only, so it is absent on the lifecycle-transition
   * responses and **null** when this store has no association row for the
   * vendor. Render the label as plain text when it is missing.
   */
  tenant_vendor_id?: number | null;
  settlement_id: number | null;
  settlement_number?: string | null;
  payout_number: string | null;
  vendor_payout_account_id: number | null;
  currency_id: number;
  destination_snapshot: Record<string, unknown> | null;
  amount: string;
  provider: string | null;
  transfer_reference: string | null;
  proof_reference: string | null;
  note: string | null;
  status: PayoutStatus | number | null;
  status_label: string | null;
  failure_code: string | null;
  failure_reason: string | null;
  hold_reason: string | null;
  hold_origin?: 'platform' | 'tenant' | null;
  requires_outcome_evidence?: boolean;
  evidence_outcome?: PayoutEvidenceOutcome | null;
  evidence_verified_at?: string | null;
  evidence_verified_by_id?: number | null;
  processing_actor_id?: number | null;
  destination_review_required?: boolean;
  can_match_destination_evidence?: boolean;
  action_replayed?: boolean;
  available_at?: string | null;
  replaces_payout_id?: number | null;
  replacement_payout_id?: number | null;
  processing_at: string | null;
  transferred_at: string | null;
  paid_at: string | null;
  held_at: string | null;
  failed_at: string | null;
  cancelled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PayoutProcessPayload {
  bank_account_reference: string;
}

export interface PayoutPaidPayload {
  note?: string | null;
}

export type PayoutEvidenceOutcome = 'paid' | 'not_executed';

interface PayoutEvidenceBase {
  evidence_reference: string;
  bank_account_reference: string;
}

export type PayoutEvidencePayload = PayoutEvidenceBase &
  (
    | { outcome: 'not_executed' }
    | {
        outcome: 'paid';
        bank_transaction_id: string;
        amount: string;
        currency_id: number;
        destination_reference: string;
        transferred_at: string;
      }
  );

export interface PayoutFailPayload {
  failure_code?: string | null;
  failure_reason?: string | null;
}

export interface PayoutHoldPayload {
  reason: string;
}

export interface PayoutRecoveryPayload {
  vendor_payout_account_id: number;
  reason: string;
}

export interface PayoutCancelPayload {
  reason?: string | null;
}

/**
 * The payout state machine, mirrored from `SettlementPayoutService`. Every
 * refused move is a **409**, so only the legal ones are offered.
 */
export function canProcessPayout(status: number | null): boolean {
  return status === PayoutStatus.PENDING;
}

export function canRecordPayoutPaid(status: number | null): boolean {
  return (
    status === PayoutStatus.PROCESSING ||
    status === PayoutStatus.OUTCOME_UNKNOWN ||
    status === PayoutStatus.FAILED
  );
}

export function canFailPayout(status: number | null): boolean {
  return status === PayoutStatus.PROCESSING || status === PayoutStatus.OUTCOME_UNKNOWN;
}

/** Retry is the only move out of FAILED — and the only one with its own key. */
export function canRetryPayout(status: number | null): boolean {
  return status === PayoutStatus.FAILED;
}

export function canHoldPayout(status: number | null): boolean {
  return (
    status === PayoutStatus.PENDING ||
    status === PayoutStatus.PROCESSING ||
    status === PayoutStatus.OUTCOME_UNKNOWN
  );
}

export function canReleasePayout(status: number | null): boolean {
  return status === PayoutStatus.HELD;
}

/** Anything that is not already finished can be cancelled. */
export function canCancelPayout(status: number | null): boolean {
  return status !== null && status !== PayoutStatus.PAID && status !== PayoutStatus.CANCELLED;
}

// ---------------------------------------------------------------------------
// Settlement settings — one row per vendor
// ---------------------------------------------------------------------------

/**
 * The schedule that decides when a vendor's statements close.
 *
 * ⚠️ Addressed by **vendor id**, not by the row's own id:
 * `GET /settlement-settings/{vendorId}`. There is no create or delete — the
 * single `PUT /settlement-settings` is an upsert keyed on `vendor_id`.
 */
export interface SettlementSetting {
  id: number;
  vendor_id: number;
  /**
   * The vendor's translated display name, from an eager-loaded relation.
   * `whenLoaded`, so it is absent on the upsert response; fall back to the id.
   */
  vendor_name?: string | null;
  /**
   * The `tenant_vendors` association row id — what `/tenant-vendors/:id`
   * takes, unlike `vendor_id`. Resolved by a tenant-scoped subquery on the
   * index and show reads only, so it is absent on the upsert response and
   * **null** when this store has no association row for the vendor. Render
   * the label as plain text when it is missing.
   */
  tenant_vendor_id?: number | null;
  currency_id: number;
  cadence: SettlementCadence | number | null;
  cadence_label: string | null;
  timezone: string | null;
  /** Which day of the month closes the period; only meaningful for monthly. */
  closing_day: number | null;
  schedule_closed_through?: string | null;
  payout_delay_days: number | null;
  minimum_payout_amount: string;
  /** A `0 | 1` tinyint, as everywhere else on this surface. */
  is_enabled: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface SettlementSettingPayload {
  vendor_id: number;
  currency_id: number;
  cadence: SettlementCadence;
  timezone: string;
  closing_day?: number | null;
  payout_delay_days?: number | null;
  minimum_payout_amount?: string | null;
  is_enabled?: 0 | 1;
}

export const SETTLEMENT_CLOSING_DAY_MIN = 1;
export const SETTLEMENT_CLOSING_DAY_MAX = 31;
export const SETTLEMENT_PAYOUT_DELAY_MAX = 365;

/** Every automatic schedule has a closing day. */
export function cadenceUsesClosingDay(cadence: number | null): boolean {
  return cadence === SettlementCadence.MONTHLY || cadence === SettlementCadence.WEEKLY || cadence === SettlementCadence.BIWEEKLY;
}
