import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionRuleStatus } from '@domain/enums/commission-rule-status';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionStatus } from '@domain/enums/commission-status';

/**
 * Commission — `Modules/Commission`.
 *
 * What the store keeps from each vendor's order line: the rules that decide
 * it, the captured commission rows, and the manual adjustments that correct
 * them.
 *
 * Four contract-wide facts shape everything here:
 *
 * - **Money is a decimal string**, and the rule's `value` is a string too even
 *   when the rule is a percentage. Nothing here is parsed.
 * - **Every enum is serialised twice**: `status` carries the backing value and
 *   `status_label` carries a **server-localized** label. The dashboard renders
 *   its own generated map so one screen cannot read differently from the next,
 *   but the labels are there.
 * - **Ids are numeric** and every route is `whereNumber` — unlike loyalty and
 *   wallet next door, which are UUID-keyed throughout.
 * - **Lists paginate under `data` + `meta`**, the third envelope `ApiClient`
 *   normalises.
 */

// ---------------------------------------------------------------------------
// Commission rules
// ---------------------------------------------------------------------------

/**
 * A commission rule. Scope is **at most one** of vendor, product or category;
 * all three null is the tenant-wide default.
 */
export interface CommissionRule {
  id: number;
  vendor_id: number | null;
  product_id: number | null;
  category_id: number | null;
  category_name?: string | null;
  product_name?: string | null;
  vendor_name?: string | null;
  tenant_vendor_id?: number | null;
  type: CommissionRuleType | string | null;
  type_label: string | null;
  /** A decimal string: a percentage when `type` is percentage, else an amount. */
  value: string;
  currency_id?: number | null;
  fixed_amount?: string | null;
  minimum_amount?: string | null;
  effective_from?: string | null;
  effective_until?: string | null;
  currency_code?: string | null;
  replaces_rule_id?: number | null;
  has_successor?: boolean;
  window_status?: 'inactive' | 'scheduled' | 'effective' | 'ended';
  priority: number | null;
  status: CommissionRuleStatus | string | null;
  status_label: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreCommissionRuleRequest` / `UpdateCommissionRuleRequest`.
 *
 * ⚠️ **`withValidator` rejects more than one scope column**, so the form picks
 * a scope *kind* and sends exactly one id — or none, for the tenant-wide rule.
 * Sending two is a 422 on a synthetic `scope` field that matches no control.
 */
export interface CommissionRulePayload {
  vendor_id?: number | null;
  product_id?: number | null;
  category_id?: number | null;
  type: CommissionRuleType;
  value: string;
  currency_id?: number | null;
  fixed_amount?: string | null;
  minimum_amount?: string | null;
  effective_from?: string | null;
  effective_until?: string | null;
  replaces_rule_id?: number;
  priority?: number | null;
  status?: CommissionRuleStatus;
}

/** `regex:/^\d+(\.\d{1,2})?$/` — unsigned, at most two decimals. */
export const COMMISSION_MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;
/** The same shape, but a leading `-` is meaningful. */
export const COMMISSION_SIGNED_MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/** Which scope column a rule uses — derived, because the API has no such field. */
export type CommissionRuleScopeKind = 'tenant' | 'vendor' | 'product' | 'category';

export function ruleScopeKind(rule: CommissionRule): CommissionRuleScopeKind {
  if (rule.vendor_id !== null) {
    return 'vendor';
  }
  if (rule.product_id !== null) {
    return 'product';
  }
  if (rule.category_id !== null) {
    return 'category';
  }
  return 'tenant';
}

/**
 * Only an inactive rule can be activated and vice versa. The service does not
 * refuse a redundant call, but offering both buttons at once says nothing.
 */
export function canActivateRule(status: string | null): boolean {
  return status === CommissionRuleStatus.INACTIVE;
}

export function canDeactivateRule(status: string | null): boolean {
  return status === CommissionRuleStatus.ACTIVE;
}

// ---------------------------------------------------------------------------
// Captured commissions
// ---------------------------------------------------------------------------

/**
 * One captured commission row, per order item.
 *
 * `resolution_trace` and `base_components` are free JSON written by the
 * resolver — they explain *why* this rule won and what the base was built
 * from, and have no declared shape, so they are rendered as JSON.
 */
export interface CommissionRateSnapshot {
  type: CommissionRuleType;
  value: string;
  currency_id: number | null;
  fixed_amount: string | null;
  minimum_amount: string | null;
  effective_from: string | null;
  effective_until: string | null;
  as_of: string | null;
}

export interface OrderItemCommission {
  id: number;
  order_id: number;
  order_item_id: number;
  order_number?: string | null;
  product_id?: number | null;
  product_name?: string | null;
  sku?: string | null;
  vendor_id: number;
  /**
   * The vendor's translated display name, from an eager-loaded relation.
   * `whenLoaded`, so it may be absent; fall back to the id.
   */
  vendor_name?: string | null;
  /**
   * The `tenant_vendors` association row id — what `/tenant-vendors/:id`
   * takes, unlike `vendor_id`. Resolved by a tenant-scoped subquery on the
   * index and show reads, and **null** when this store has no association row
   * for the vendor (possible on historical rows). Render the label as plain
   * text when it is missing.
   */
  tenant_vendor_id?: number | null;
  currency_id: number;
  gross_amount: string;
  commission_base_amount: string;
  commission_amount: string;
  commission_percentage: string | null;
  commission_type: CommissionRuleType | string | null;
  commission_value: string;
  commission_rule_id: number | null;
  commission_rule_label?: string | null;
  /** Which layer of the cascade answered — a `CommissionResolutionSource` key. */
  resolution_source: string | null;
  resolution_trace: Record<string, unknown> | null;
  rate_snapshot?: CommissionRateSnapshot | null;
  base_components: Record<string, unknown> | null;
  status: CommissionStatus | number | null;
  status_label: string | null;
  settled_at: string | null;
  created_at: string | null;
}

/**
 * `GET /commissions/preview` — a what-if against the live rule cascade.
 *
 * The response is whatever `CommissionService::preview` returns rather than a
 * resource, so it is treated as an opaque record and rendered as JSON beside
 * the few fields that are always present.
 */
export interface CommissionPreviewPayload {
  vendor_id: number;
  amount: string;
  product_id?: number | null;
  category_id?: number | null;
  tax_amount?: string | null;
  quantity?: number | null;
  currency_id?: number | null;
  shipping_share?: string | null;
  as_of?: string | null;
}

export interface CommissionPreviewResult {
  commission: { amount: string };
  base: { base: string };
  resolution: CommissionRateSnapshot & { source: string };
  non_binding: boolean;
  message: string;
}

/** `POST /commissions/capture` — captures a whole order, not one line. */
export interface CommissionCapturePayload {
  order_id: number;
}

/** Capture answers only how many rows it wrote. */
export interface CommissionCaptureResult {
  captured_count: number;
}

// ---------------------------------------------------------------------------
// Manual adjustments
// ---------------------------------------------------------------------------

export interface CommissionAdjustment {
  id: number;
  vendor_id: number;
  /**
   * The vendor's translated display name, from an eager-loaded relation.
   * `whenLoaded`, so it is absent on the store response; fall back to the id.
   */
  vendor_name?: string | null;
  /**
   * The `tenant_vendors` association row id — what `/tenant-vendors/:id`
   * takes, unlike `vendor_id`. Resolved by a tenant-scoped subquery on the
   * index read only, so it is absent on the store response and **null** when
   * this store has no association row for the vendor. Render the label as
   * plain text when it is missing.
   */
  tenant_vendor_id?: number | null;
  currency_id: number;
  order_id: number | null;
  order_number?: string | null;
  order_item_id: number | null;
  order_item_commission_id: number | null;
  /** Written only by the refund pipeline, never by this dashboard. */
  refund_id: number | null;
  /** **Signed** and `not_in:0` — a negative gives commission back. */
  amount: string;
  type: CommissionAdjustmentType | number | null;
  type_label: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  actor_type: string | null;
  actor_id: number | null;
  created_at: string | null;
}

/**
 * `StoreCommissionAdjustmentRequest`.
 *
 * ⚠️ **`REFUND` and `RETURN` are system-only** (`CommissionAdjustmentType::
 * systemOnly()`) and are rejected here — the refund pipeline writes those. The
 * three types an operator may choose are correction, goodwill and manual, and
 * `withValidator` requires a reason for **all three**, so `reason` is
 * effectively required even though `rules()` marks it nullable.
 */
export interface CommissionAdjustmentPayload {
  idempotency_key: string;
  vendor_id: number;
  currency_id: number;
  amount: string;
  type: CommissionAdjustmentType;
  reason?: string | null;
  order_id?: number | null;
  order_item_id?: number | null;
  order_item_commission_id?: number | null;
  metadata?: Record<string, unknown> | null;
}

/** The three types an operator may write; the other two are system-only. */
export const MANUAL_COMMISSION_ADJUSTMENT_TYPES: readonly CommissionAdjustmentType[] = [
  CommissionAdjustmentType.CORRECTION,
  CommissionAdjustmentType.GOODWILL,
  CommissionAdjustmentType.MANUAL,
];

export function isSystemOnlyAdjustmentType(type: number | null): boolean {
  return type === CommissionAdjustmentType.REFUND || type === CommissionAdjustmentType.RETURN;
}

export const COMMISSION_REASON_MAX_LENGTH = 2000;
