import { LoyaltyAccountStatus } from '@domain/enums/loyalty-account-status';
import { LoyaltyAdjustmentStatus } from '@domain/enums/loyalty-adjustment-status';
import { LoyaltyExportStatus } from '@domain/enums/loyalty-export-status';
import { LoyaltyOutstandingPointsDisposition } from '@domain/enums/loyalty-outstanding-points-disposition';
import { LoyaltyProgramStatus } from '@domain/enums/loyalty-program-status';
import { LoyaltyProgramVersionStatus } from '@domain/enums/loyalty-program-version-status';
import { LoyaltyQualificationMetric } from '@domain/enums/loyalty-qualification-metric';
import { LoyaltyTierStatus } from '@domain/enums/loyalty-tier-status';

/**
 * Loyalty — `Modules/Loyalty`.
 *
 * The largest module on this surface: thirteen permission keys over a points
 * program, its rule versions, its tiers, customer accounts, maker-checker
 * adjustments, four reports and a full async export.
 *
 * Five contract-wide facts shape everything here:
 *
 * - **Every id is a `public_id` UUID.** Every route is `whereUuid`-constrained
 *   and no numeric id is ever serialised.
 * - **Every list answers `{items, pagination: {current_page, last_page,
 *   total}}`** — `items` are **raw Eloquent models**, not resources, and the
 *   pagination block omits `per_page`. The client restores the requested size
 *   with `withRequestedPageSize`.
 * - **Enums arrive as their key string** (`status: 'active'`) on the
 *   hand-built detail payloads, and as **backing integers** on the raw-model
 *   list rows, because Laravel casts them. The same field therefore has two
 *   wire shapes depending on which route answered — see {@link readEnumValue}.
 * - **Points are integers, not money.** Nothing in this module is a decimal
 *   string; `qualifying_spend_minor` and `amount_cap_minor` are minor units.
 * - ⚠️ **`LoyaltyException` has no renderer**, so every domain refusal —
 *   including "this store has no loyalty program" — surfaces as a generic
 *   **500** rather than the 422 the exception declares. `WalletException` next
 *   door was given a renderer for exactly this reason (API-001) and Loyalty
 *   was missed. Recorded in
 *   `tenant-dashboard-frontend-documentation/backend-patches/`.
 */

/**
 * Reads an enum field that may arrive as its backing integer (raw-model list
 * rows) or as its key string (hand-built detail payloads).
 *
 * Returns `null` for a key string, because mapping `'winding_down'` back to
 * `5` client-side would mean re-deriving `strtolower($case->name)` — a rule
 * the generator does not emit and that would silently rot. Callers that have
 * the key render it; callers that have the integer use the generated map.
 */
export function readEnumValue<T extends number>(value: unknown): T | null {
  return typeof value === 'number' ? (value as T) : null;
}

// ---------------------------------------------------------------------------
// Program
// ---------------------------------------------------------------------------

/** What `GET /loyalty/program` answers — hand-built, so keys *and* ids. */
export interface LoyaltyProgram {
  public_id: string;
  code: string | null;
  /** `strtolower` of the enum case name. */
  status: string | null;
  status_id: LoyaltyProgramStatus | null;
  currency_id: number | null;
  current_version: { public_id: string; version_number: number } | null;
}

/** `UpdateProgramRequest` — three fields, all `sometimes`, and it is an upsert. */
export interface LoyaltyProgramPayload {
  code?: string;
  currency_id?: number;
  timezone?: string;
}

/** `regex:/^[A-Z0-9_-]+$/i`, `max:64` — shared by programs and tiers. */
export const LOYALTY_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
export const LOYALTY_CODE_MAX_LENGTH = 64;

/**
 * `BeginProgramWindDownRequest`.
 *
 * `wind_down_ends_at` is required for the two dispositions that need a
 * deadline, and `replacement_program` is required for the migration one — the
 * form mirrors both so the operator is told before the round trip.
 */
export interface LoyaltyWindDownPayload {
  outstanding_points_disposition: LoyaltyOutstandingPointsDisposition;
  wind_down_ends_at?: string | null;
  replacement_program?: string | null;
}

/** Which wind-down dispositions need a published deadline. */
export function windDownNeedsDeadline(
  disposition: LoyaltyOutstandingPointsDisposition | null,
): boolean {
  return (
    disposition === LoyaltyOutstandingPointsDisposition.REDEEM_DURING_WIND_DOWN ||
    disposition === LoyaltyOutstandingPointsDisposition.EXPIRE_AT_PUBLISHED_DEADLINE
  );
}

export function windDownNeedsReplacement(
  disposition: LoyaltyOutstandingPointsDisposition | null,
): boolean {
  return disposition === LoyaltyOutstandingPointsDisposition.MIGRATE_TO_REPLACEMENT_PROGRAM;
}

// ---------------------------------------------------------------------------
// Program versions
// ---------------------------------------------------------------------------

/**
 * A rule version as it appears in the **list** — a raw model, so enums are
 * integers and the full rule set is present.
 *
 * ⚠️ `GET /loyalty/program/versions/{version}` returns only
 * `{public_id, version_number}` — the rules themselves are **not** readable
 * one at a time, so a draft can only be reviewed from the list row that
 * carries them.
 */
export interface LoyaltyProgramVersion {
  public_id: string;
  version_number: number;
  status: LoyaltyProgramVersionStatus | number | null;
  effective_from: string | null;
  effective_to: string | null;
  earn_numerator: number;
  earn_denominator: number;
  value_numerator: number;
  value_denominator: number;
  minimum_redemption_points: number | null;
  redemption_increment: number | null;
  percentage_cap: string | null;
  amount_cap_minor: number | null;
  reservation_ttl_minutes: number | null;
  expiry_days: number | null;
  minimum_grace_days: number | null;
  qualification_metric: LoyaltyQualificationMetric | number | null;
  negative_floor: number | null;
  adjustment_threshold_points: number | null;
  maker_checker_required: boolean;
  tenant_funded: boolean;
  created_at: string | null;
}

/**
 * `StoreProgramVersionRequest`.
 *
 * The four ratio fields are required; everything else is `sometimes`. The
 * booleans go out as `0 | 1` integers (`Rule::in([0, 1])`), not as `true` —
 * the same asymmetry the gift-card policy has.
 */
export interface LoyaltyProgramVersionPayload {
  earn_numerator: number;
  earn_denominator: number;
  value_numerator: number;
  value_denominator: number;
  minimum_redemption_points?: number;
  redemption_increment?: number;
  percentage_cap?: string;
  amount_cap_minor?: number | null;
  reservation_ttl_minutes?: number;
  expiry_days?: number | null;
  minimum_grace_days?: number;
  qualification_metric?: LoyaltyQualificationMetric;
  negative_floor?: number;
  first_order_bonus_points?: number;
  adjustment_threshold_points?: number;
  tenant_timezone?: string;
  fund_discount?: 0 | 1;
  fund_tax?: 0 | 1;
  fund_shipping?: 0 | 1;
  fund_fees?: 0 | 1;
  fund_gift_card?: 0 | 1;
  fund_loyalty?: 0 | 1;
  redeem_discount?: 0 | 1;
  redeem_tax?: 0 | 1;
  redeem_shipping?: 0 | 1;
  redeem_fees?: 0 | 1;
  stacking_allowed?: 0 | 1;
  first_order_bonus_enabled?: 0 | 1;
  maker_checker_required?: 0 | 1;
  tenant_funded?: 0 | 1;
}

/** `between:1,1440` on `reservation_ttl_minutes`; `between:0,100` on the cap. */
export const LOYALTY_VERSION_LIMITS = {
  minReservationMinutes: 1,
  maxReservationMinutes: 1440,
  minPercentageCap: 0,
  maxPercentageCap: 100,
} as const;

/** Only a draft can be activated; the service refuses anything else. */
export function canActivateVersion(status: number | null): boolean {
  return status === LoyaltyProgramVersionStatus.DRAFT;
}

// ---------------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------------

export interface LoyaltyTierTranslation {
  locale: string;
  name: string | null;
  description: string | null;
}

/**
 * A tier list row — a raw model, so enums are integers.
 *
 * The model declares no `$hidden`, so the numeric `id` is on the wire even
 * though every *route* is keyed by `public_id`. It is the only way to build
 * the account list's `tier_id` filter, which compares the numeric column.
 */
export interface LoyaltyTier {
  id: number;
  public_id: string;
  code: string;
  qualification_metric: LoyaltyQualificationMetric | number | null;
  threshold_value: number;
  evaluation_window_days: number | null;
  grace_period_days: number | null;
  earn_multiplier_numerator: number;
  earn_multiplier_denominator: number;
  benefit_codes: readonly string[] | null;
  status: LoyaltyTierStatus | number | null;
  sort_order: number | null;
  effective_from: string | null;
  effective_to: string | null;
}

/**
 * `GET /loyalty/tiers/{tier}` — hand-built, so `qualification_metric` is a
 * **key string** here and an integer in the list, and there is no `status` or
 * `sort_order` at all.
 */
export interface LoyaltyTierDetail {
  public_id: string;
  code: string;
  qualification_metric: string | null;
  threshold_value: number;
  evaluation_window_days: number | null;
  grace_period_days: number | null;
  earn_multiplier_numerator: number;
  earn_multiplier_denominator: number;
  benefit_codes: readonly string[];
  effective_from: string | null;
  effective_to: string | null;
  translations: readonly LoyaltyTierTranslation[];
}

/**
 * `StoreTierRequest`.
 *
 * `translations` is a **list of rows** keyed by `locale`, not the locale map
 * most of this surface uses — and it is `required|array|min:1`, so at least
 * one locale must be supplied.
 */
export interface LoyaltyTierPayload {
  code?: string;
  qualification_metric?: LoyaltyQualificationMetric;
  threshold_value?: number;
  earn_multiplier_numerator?: number;
  earn_multiplier_denominator?: number;
  evaluation_window_days?: number;
  grace_period_days?: number;
  benefit_codes?: readonly string[];
  sort_order?: number;
  effective_from?: string | null;
  effective_to?: string | null;
  translations?: readonly { locale: string; name: string; description?: string | null }[];
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** An account list row — a raw model with `user`, `loyaltyProgram` and `tier`. */
export interface LoyaltyAccount {
  public_id: string;
  user_id: number | null;
  tier_id: number | null;
  status: LoyaltyAccountStatus | number | null;
  points_balance: number;
  reserved_points: number;
  lifetime_points_earned: number;
  qualifying_points: number;
  /** Minor units, not a decimal string. */
  qualifying_spend_minor: number;
  tier_qualified_at: string | null;
  tier_expires_at: string | null;
  last_activity_at: string | null;
  user?: { id: number; name?: string | null; email?: string | null } | null;
  tier?: { public_id?: string; code?: string | null } | null;
}

/**
 * `GET /loyalty/accounts/{account}` — hand-built.
 *
 * It adds `available_points` (balance minus reserved, computed server-side)
 * and drops `user_id` and the relations the list row carries, so the detail is
 * **narrower** than the row that links to it.
 *
 * ⚠️ A missing account answers **`{}` with a 200**, not a 404 — the service
 * returns an empty array. {@link isMissingAccount} is how that is detected.
 */
export interface LoyaltyAccountDetail {
  user?: LoyaltyAccount['user'];
  tier?: LoyaltyAccount['tier'];
  public_id?: string;
  status?: string | null;
  status_id?: LoyaltyAccountStatus | null;
  points_balance?: number;
  reserved_points?: number;
  available_points?: number;
  lifetime_points_earned?: number;
  qualifying_points?: number;
  tier_qualified_at?: string | null;
  tier_expires_at?: string | null;
}

/** The show route answers `{}` for an unknown account rather than 404ing. */
export function isMissingAccount(detail: LoyaltyAccountDetail | undefined): boolean {
  return !detail || detail.public_id === undefined;
}

/** `SuspendAccountRequest` — a reason is required and audited. */
export interface LoyaltyAccountSuspendPayload {
  reason: string;
}

export const LOYALTY_SUSPEND_REASON_MAX_LENGTH = 1000;

export function canSuspendAccount(status: number | null): boolean {
  return status === LoyaltyAccountStatus.ACTIVE;
}

export function canResumeAccount(status: number | null): boolean {
  return status === LoyaltyAccountStatus.SUSPENDED;
}

// ---------------------------------------------------------------------------
// Adjustments — maker-checker
// ---------------------------------------------------------------------------

/** An adjustment list row — a raw model with `loyaltyAccount.user`, maker, checker. */
export interface LoyaltyAdjustment {
  public_id: string;
  loyalty_account_id: number;
  /** **Signed**: negative takes points away. `not_in:0`. */
  points: number;
  reason_code: number;
  explanation: string | null;
  status: LoyaltyAdjustmentStatus | number | null;
  maker_id: number | null;
  maker_type: string | null;
  checker_id: number | null;
  checker_type: string | null;
  decision_note: string | null;
  decided_at: string | null;
  credit_expires_at: string | null;
  created_at: string | null;
  loyalty_account?: {
    public_id?: string;
    user?: { id: number; name?: string | null } | null;
  } | null;
}

/**
 * `StoreAdjustmentRequest`.
 *
 * `points` is signed and `not_in:0`. `idempotency_key` is **required** and is
 * enforced by a `(tenant_id, idempotency_key)` unique index: replaying the
 * same key returns the original request rather than posting a second
 * adjustment, but replaying it with a *different* account or point value is a
 * conflict.
 */
export interface LoyaltyAdjustmentPayload {
  points: number;
  reason_code: number;
  explanation: string;
  credit_expiry_policy?: number;
  credit_expires_at?: string | null;
  idempotency_key?: string;
}

/**
 * `DecideAdjustmentRequest`.
 *
 * ⚠️ **A decision requires the operator's own password** (`current_password:
 * tenant-api`) alongside the note — a step-up re-authentication, because
 * approving an adjustment moves points. The value is sent once and never
 * stored, logged or retained by this client.
 */
export interface LoyaltyAdjustmentDecisionPayload {
  decision_note: string;
  password: string;
}

export const LOYALTY_DECISION_NOTE_MAX_LENGTH = 2000;
export const LOYALTY_EXPLANATION_MAX_LENGTH = 2000;

/** Only a pending request can be decided. */
export function canDecideAdjustment(status: number | null): boolean {
  return status === LoyaltyAdjustmentStatus.PENDING;
}

/**
 * Whether the signed-in admin made this request.
 *
 * `LoyaltyAdjustmentService::approve` refuses self-approval outright, so the
 * decision controls are hidden for one's own request rather than offered and
 * then refused. The server enforces it regardless.
 */
export function isOwnAdjustment(
  adjustment: Pick<LoyaltyAdjustment, 'maker_id' | 'maker_type'>,
  actorId: number | null | undefined,
): boolean {
  return (
    adjustment.maker_type === 'tenant_admin' &&
    typeof actorId === 'number' &&
    adjustment.maker_id === actorId
  );
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

/** `GET /loyalty/liability`. `currency_id` is always `null` today. */
export interface LoyaltyLiability {
  outstanding_points: number;
  reserved_points: number;
  available_points: number;
  /** Negative balances, as a negative total. */
  negative_points: number;
  currency_id: number | null;
}

/** `GET /loyalty/reports/aging` — fixed 7/30/60/90-day buckets. */
export interface LoyaltyAgingBucket {
  days: number;
  points: number;
}

export interface LoyaltyAging {
  buckets: readonly LoyaltyAgingBucket[];
}

/** `GET /loyalty/reports/engagement`. */
export interface LoyaltyEngagement {
  active_accounts: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
}

/**
 * `GET /loyalty/reconciliation`.
 *
 * ⚠️ **This "report" is a write.** `reconcileTenant` walks every account,
 * records a mismatch row for each drift it finds and *resolves* risk alerts
 * that no longer drift — on a `GET`. It is therefore run from an explicit
 * button with a confirmation, never on page load.
 */
export interface LoyaltyReconciliation {
  tenant_id: number;
  status?: number;
  mismatches: number | null;
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/**
 * The four report types `GenerateLoyaltyExportJob` knows how to build.
 *
 * `StoreExportRequest` validates only `integer|min:1`, so an unknown type is
 * accepted by the API and then fails inside the job with an
 * `InvalidArgumentException`. The client offers exactly these four.
 */
export const LOYALTY_EXPORT_REPORT_TYPES = {
  TRANSACTIONS: 1,
  ACCOUNTS: 2,
  POINT_LOTS: 3,
  ADJUSTMENTS: 4,
} as const;

export type LoyaltyExportReportType =
  (typeof LOYALTY_EXPORT_REPORT_TYPES)[keyof typeof LOYALTY_EXPORT_REPORT_TYPES];

export const LOYALTY_EXPORT_REPORT_TYPE_VALUES: readonly LoyaltyExportReportType[] = Object.values(
  LOYALTY_EXPORT_REPORT_TYPES,
);

export interface LoyaltyExportPayload {
  report_type: LoyaltyExportReportType;
  filters?: Record<string, unknown>;
}

/** `POST /loyalty/exports` answers 202 with these two fields. */
export interface LoyaltyExportDispatch {
  public_id: string;
  /** The key string, e.g. `'queued'`. */
  status: string;
}

/**
 * `GET /loyalty/exports/{export}`.
 *
 * `download_available` already folds in both conditions — completed *and* not
 * expired — so the client never re-derives it. A missing export answers `{}`
 * with a 200, like the account show route.
 */
export interface LoyaltyExportStatusResponse {
  public_id?: string;
  status?: string;
  download_available?: boolean;
  row_count?: number | null;
  expires_at?: string | null;
}

/** Polling should stop once the job can no longer change. */
export const LOYALTY_TERMINAL_EXPORT_KEYS: readonly string[] = ['completed', 'failed', 'expired'];

export function isTerminalExportStatus(status: string | undefined): boolean {
  return status !== undefined && LOYALTY_TERMINAL_EXPORT_KEYS.includes(status);
}

/** Maps the key string back to the generated enum, for a status chip. */
export function exportStatusValue(status: string | undefined): LoyaltyExportStatus | null {
  switch (status) {
    case 'queued':
      return LoyaltyExportStatus.QUEUED;
    case 'processing':
      return LoyaltyExportStatus.PROCESSING;
    case 'completed':
      return LoyaltyExportStatus.COMPLETED;
    case 'failed':
      return LoyaltyExportStatus.FAILED;
    case 'expired':
      return LoyaltyExportStatus.EXPIRED;
    default:
      return null;
  }
}
