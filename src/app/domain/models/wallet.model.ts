import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletAdjustmentDirection } from '@domain/enums/wallet-adjustment-direction';
import { WalletAdjustmentStatus } from '@domain/enums/wallet-adjustment-status';
import { WalletExportStatus } from '@domain/enums/wallet-export-status';
import { WalletLedgerEntryType } from '@domain/enums/wallet-ledger-entry-type';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';

/**
 * Wallet — `Modules/Wallet`.
 *
 * Customer store credit: accounts, their ledger, maker-checker adjustments,
 * reconciliation cases, the liability report and an async export.
 *
 * Five contract-wide facts shape everything here:
 *
 * - **Money is a decimal string end to end.** `balance`, `held_balance`,
 *   `amount` and the liability totals are all strings, and the server does the
 *   arithmetic (`available_balance` is `bcsub(balance, held)`). Nothing in this
 *   feature parses them.
 * - **Enums arrive in three different shapes in one module.** The account and
 *   ledger payloads are hand-built and serialise each enum as
 *   `{value, name, label}` — with a **server-localized label**. The adjustment,
 *   case and export lists return **raw Eloquent models**, so the same enums are
 *   bare backing integers there. {@link enumValue} reads either.
 * - **Every id in a path is a `public_id` UUID** (`whereUuid`), but the raw-model
 *   lists also put the numeric `id`, `tenant_id`, `idempotency_key` and
 *   `payload_hash` on the wire, because the models declare no `$hidden`.
 * - **Every list omits `per_page`** from its `{items, pagination:{current_page,
 *   last_page, total}}` block, like loyalty and gift cards.
 * - **Refused state changes are `409`, and self-approval is `403`.** Unlike
 *   Loyalty, `WalletException` *does* have a renderer (`bootstrap/app.php`,
 *   API-001), so these arrive with their real status and a localized message.
 *   The renderer puts `errors` as a **list of error codes**, not a field map, so
 *   there is nothing to attach to a form control — the message is the whole
 *   story.
 */

/** Reads an enum that may arrive as `{value}` or as a bare backing integer. */
export function enumValue<T extends number>(value: unknown): T | null {
  if (typeof value === 'number') {
    return value as T;
  }
  if (value && typeof value === 'object' && typeof (value as WalletEnum).value === 'number') {
    return (value as WalletEnum).value as T;
  }
  return null;
}

/**
 * The hand-built enum envelope.
 *
 * `label` is translated **server-side** from the `Accept-Language` header. The
 * dashboard still renders its own generated label map, so the two stay
 * consistent with every other screen and a backend catalogue change cannot
 * make one table read differently from the next.
 */
export interface WalletEnum {
  value: number;
  name: string;
  label: string;
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/**
 * An account row. `GET /wallet/accounts` and `GET /wallet/accounts/{uuid}`
 * share this shape — the list wraps it in `items`, the show route wraps it in
 * `{account: …}`.
 */
export interface WalletAccount {
  tenant_frozen_at?: string | null;
  compliance_frozen_at?: string | null;
  public_id: string;
  currency: { id: number; code: string } | null;
  /** Decimal strings. `available_balance` is computed server-side. */
  posted_balance: string;
  held_balance: string;
  available_balance: string;
  status: WalletEnum | WalletAccountStatus | number | null;
  last_activity_at: string | null;
  user?: { id: number; name: string; email: string } | null;
}

/** A ledger entry. `direction` is a plain string here, not an enum. */
export interface WalletLedgerEntry {
  public_id: string;
  entry_type: WalletEnum | WalletLedgerEntryType | number | null;
  direction: 'credit' | 'debit';
  amount: string;
  balance_after: string;
  description: string | null;
  effective_at: string | null;
  created_at: string | null;
}

/**
 * `WalletAccountStatusRequest` — shared by all four lifecycle routes.
 *
 * `reason_code` is a free `string|max:64`, not an enum: there is no catalogue
 * of codes anywhere on this guard, so the client cannot offer a list.
 */
export interface WalletAccountStatusPayload {
  reason_code: string;
  note?: string | null;
}

export const WALLET_REASON_CODE_MAX_LENGTH = 64;
export const WALLET_NOTE_MAX_LENGTH = 2000;

/**
 * The account state machine, mirrored from `WalletReportingService`. A refused
 * transition is a **409**, so offering only the legal move keeps the operator
 * out of a conflict they cannot see coming.
 */
export function canFreezeAccount(status: number | null): boolean {
  return status === WalletAccountStatus.ACTIVE;
}

export function canUnfreezeAccount(status: number | null): boolean {
  return status === WalletAccountStatus.FROZEN;
}

export function canBeginClosingAccount(status: number | null): boolean {
  return status === WalletAccountStatus.ACTIVE;
}

/**
 * Closing is the strict one: `close` additionally requires a zero posted
 * balance, a zero held balance, no pending adjustment and no open or
 * investigating case. The first three are visible on this screen and are
 * checked here; the case check is not, so a close can still be refused with a
 * 409 that the page surfaces as the server's own message.
 */
export function canCloseAccount(
  status: number | null,
  postedBalance: string | undefined,
  heldBalance: string | undefined,
): boolean {
  return (
    status === WalletAccountStatus.CLOSING &&
    isZeroAmount(postedBalance) &&
    isZeroAmount(heldBalance)
  );
}

/**
 * Whether a decimal string is zero, without `parseFloat`.
 *
 * `Money::eq(balance, '0.00')` is the server's test; `'0'`, `'0.00'` and
 * `'-0.00'` all mean the same thing and any of them can be on the wire.
 */
export function isZeroAmount(amount: string | undefined): boolean {
  if (amount === undefined) {
    return false;
  }
  return /^-?0*(\.0*)?$/.test(amount.trim());
}

// ---------------------------------------------------------------------------
// Adjustments — maker-checker
// ---------------------------------------------------------------------------

/** An adjustment row — a **raw model**, so enums are integers. */
export interface WalletAdjustment {
  id: number;
  public_id: string;
  wallet_account_id: number;
  currency_id: number;
  direction: WalletAdjustmentDirection | number | null;
  /** A positive decimal string; `direction` carries the sign. */
  amount: string;
  status: WalletAdjustmentStatus | number | null;
  reason_code: string | null;
  note: string | null;
  decision_note: string | null;
  requested_by_type: string | null;
  requested_by_id: number | null;
  decided_by_type: string | null;
  decided_by_id: number | null;
  requested_at: string | null;
  decided_at: string | null;
  posted_at: string | null;
  failure_code: string | null;
  wallet_account?: {
    public_id?: string;
    user?: { id: number; name?: string | null; email?: string | null } | null;
  } | null;
}

/**
 * `StoreWalletAdjustmentRequest`.
 *
 * `amount` is a **positive** decimal string and `direction` decides whether it
 * is a credit or a debit — unlike the loyalty adjustment, whose points are
 * signed, and unlike the gift-card adjustment, whose amount is signed. Three
 * adjacent modules, three conventions.
 *
 * ⚠️ The idempotency key travels as an **`Idempotency-Key` header**, not a body
 * field. Omitting it is a 422 on a field named `idempotency_key` that no
 * payload ever contained.
 */
export interface WalletAdjustmentPayload {
  direction: WalletAdjustmentDirection;
  amount: string;
  reason_code: string;
  /** Required here, unlike the lifecycle note. */
  note: string;
}

/** `DecideWalletAdjustmentRequest` — a note, and nothing else. */
export interface WalletAdjustmentDecisionPayload {
  decision_note: string;
}

export const WALLET_DECISION_NOTE_MAX_LENGTH = 2000;
/** `Money::isValidPositiveAmount` — a positive decimal with at most 2 places. */
export const WALLET_AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export function canDecideAdjustment(status: number | null): boolean {
  return status === WalletAdjustmentStatus.PENDING;
}

/**
 * Whether the signed-in admin raised this request.
 *
 * `assertNotSelfApproval` refuses the maker as checker with a **403**, so the
 * decision controls are hidden rather than offered and then refused. The
 * server enforces it regardless of what the client shows.
 *
 * `requested_by_type` is the actor's **PHP class name** (`$user::class`), not a
 * morph alias, so it is compared by suffix rather than by an exact string this
 * client would otherwise have to hard-code.
 */
export function isOwnAdjustment(
  adjustment: Pick<WalletAdjustment, 'requested_by_type' | 'requested_by_id'>,
  actorId: number | null | undefined,
): boolean {
  return (
    typeof actorId === 'number' &&
    adjustment.requested_by_id === actorId &&
    (adjustment.requested_by_type ?? '').endsWith('TenantAdmin')
  );
}

// ---------------------------------------------------------------------------
// Reconciliation cases
// ---------------------------------------------------------------------------

/** A case row — a **raw model**, so enums are integers. */
export interface WalletReconciliationCase {
  compensation?: { amount: string; direction: number } | null;
  account_public_id?: string | null;
  revision?: number;
  events?: Record<string, unknown>[];
  id: number;
  public_id: string;
  wallet_account_id: number | null;
  case_type: WalletReconciliationCaseType | number | null;
  severity: WalletReconciliationSeverity | number | null;
  status: WalletReconciliationStatus | number | null;
  expected_amount: string | null;
  actual_amount: string | null;
  difference_amount: string | null;
  evidence: Record<string, unknown> | null;
  resolution_note: string | null;
  detected_at: string | null;
  last_detected_at: string | null;
  resolved_at: string | null;
}

/** `resolveCase` validates inline: `resolution_note` is `required|string`. */
export interface WalletCaseResolvePayload {
  resolution_note: string;
}

/**
 * Only a live case can be resolved — re-resolving a terminal one would
 * overwrite the original evidence, so the service answers **409**.
 */
export function canResolveCase(status: number | null): boolean {
  return (
    status === WalletReconciliationStatus.OPEN ||
    status === WalletReconciliationStatus.INVESTIGATING
  );
}

// ---------------------------------------------------------------------------
// Liability
// ---------------------------------------------------------------------------

/** One row per currency the store actually holds wallet balances in. */
export interface WalletLiabilityRow {
  opening_balance?: string;
  credits?: string;
  debits?: string;
  closing_balance?: string;
  cutoff_at?: string;
  currency_id: number;
  currency_code: string;
  posted_liability: string;
  held_amount: string;
  available_liability: string;
  active_accounts: number | null;
  open_cases: number | null;
  unknown_account_status_count?: number;
  unknown_case_status_count?: number;
  as_of: string;
}

export interface WalletLiability {
  cutoff_at?: string;
  reconciliation_run_public_id?: string | null;
  tenant_id: number;
  rows: readonly WalletLiabilityRow[];
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/** `export_type` is validated `in:ledger,accounts` — a string, not an enum. */
export const WALLET_EXPORT_TYPES = ['ledger', 'accounts'] as const;
export type WalletExportType = (typeof WALLET_EXPORT_TYPES)[number];

export interface WalletExportPayload {
  export_type: WalletExportType;
  filters?: Record<string, unknown>;
}

/** `POST /wallet/exports` answers 202 with the uuid and the status **name**. */
export interface WalletExportDispatch {
  public_id: string;
  /** The enum case name, e.g. `QUEUED` — upper case, unlike loyalty's `queued`. */
  status: string;
}

/** `GET /wallet/exports/{uuid}` answers the raw model under `export`. */
export interface WalletExport {
  cutoff_at?: string;
  truncated?: boolean;
  reconciliation_run_public_id?: string | null;
  public_id: string;
  export_type: string;
  status: WalletExportStatus | number | null;
  row_count: number | null;
  storage_disk: string | null;
  file_path: string | null;
  checksum: string | null;
  failure_code: string | null;
  requested_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
}

export function isTerminalExportStatus(status: number | null): boolean {
  return (
    status === WalletExportStatus.COMPLETED ||
    status === WalletExportStatus.FAILED ||
    status === WalletExportStatus.EXPIRED
  );
}

/**
 * Maps the dispatch response's status **name** to its generated value.
 *
 * The queue route answers `WalletExportStatus::QUEUED->name`, so the one place
 * a name appears is here; every other status on this surface is an integer.
 */
export function exportStatusFromName(name: string | undefined): WalletExportStatus | null {
  switch (name) {
    case 'QUEUED':
      return WalletExportStatus.QUEUED;
    case 'PROCESSING':
      return WalletExportStatus.PROCESSING;
    case 'COMPLETED':
      return WalletExportStatus.COMPLETED;
    case 'FAILED':
      return WalletExportStatus.FAILED;
    case 'EXPIRED':
      return WalletExportStatus.EXPIRED;
    default:
      return null;
  }
}

export interface WalletReconciliationRun {
  finding_count?: number;
  unowned_sources?: number;
  findings?: { public_id: string; case_type: number; evidence_hash: string; detected_at: string }[];
  request_key?: string;
  public_id: string;
  status: number;
  scanned_accounts: number;
  mismatched_accounts: number;
  cursor?: number;
  last_account_id?: number;
  created_at: string;
  completed_at: string | null;
}
