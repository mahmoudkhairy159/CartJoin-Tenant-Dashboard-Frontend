import type { JsonEditorValue } from '@cartjoin/dashboard-core/json-value-editor';

import { PromotionStatus } from '@domain/enums/promotion-status';

/**
 * Promotions — `Modules/Promotion`.
 *
 * A promotion is a named set of **rules** (when it applies) and **rewards**
 * (what it gives), evaluated by the pricing pipeline. Three things about the
 * contract are unusual enough to state:
 *
 * - **`type`, `condition_type` and `reward_type` are free strings**
 *   (`string|max:100`), not enums. The backend ships no catalogue of accepted
 *   values on this guard, so this client cannot offer a picker for any of
 *   them without inventing one.
 * - **`payload_json` accepts an object, a list, or null.** Known kinds have
 *   server-side requirements, while custom kinds can carry arbitrary settings.
 * - **A promotion is always born a draft.** `status` on create accepts only
 *   `DRAFT`; on update it accepts `DRAFT`, `ENDED` and `CANCELLED` but
 *   deliberately **not `ACTIVE`** — going live has to run the overlap check,
 *   which only `POST /promotions/{id}/activate` performs.
 */

export type PromotionSettings = JsonEditorValue;

export interface PromotionRule {
  id: number;
  condition_type: string;
  payload_json: PromotionSettings;
}

export interface PromotionReward {
  id: number;
  reward_type: string;
  payload_json: PromotionSettings;
}

export interface Promotion {
  id: number;
  tenant_id: number;
  name: string;
  type: string;
  status: PromotionStatus | null;
  starts_at: string | null;
  ends_at: string | null;
  priority: number | null;
  is_stackable: boolean;
  /** Eager-loaded on both index and show — `indexWith()` asks for them. */
  rules?: readonly PromotionRule[];
  rewards?: readonly PromotionReward[];
  /** The polymorphic actor that created it; there is no tenant-side page for it. */
  created_by_id: number | null;
  created_by_type: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** One rule or reward as the write requests accept it — no `id`. */
export interface PromotionRulePayload {
  condition_type: string;
  payload_json: PromotionSettings;
}

export interface PromotionRewardPayload {
  reward_type: string;
  payload_json: PromotionSettings;
}

/**
 * `rules` and `rewards` are `nullable|array` and the service rewrites each set
 * from whatever arrives, so sending either replaces it wholesale.
 */
export interface PromotionPayload {
  name?: string;
  type?: string;
  status?: PromotionStatus;
  priority?: number | null;
  is_stackable?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  rules?: readonly PromotionRulePayload[];
  rewards?: readonly PromotionRewardPayload[];
}

/** The only status a create request will accept. */
export const PROMOTION_CREATE_STATUS = PromotionStatus.DRAFT;

/**
 * The statuses `UpdatePromotionRequest` accepts.
 *
 * `ACTIVE` is absent on purpose: activation runs an overlap check against
 * other non-stackable promotions at the same priority, and only the dedicated
 * route performs it.
 */
export const PROMOTION_UPDATABLE_STATUSES: readonly PromotionStatus[] = [
  PromotionStatus.DRAFT,
  PromotionStatus.ENDED,
  PromotionStatus.CANCELLED,
];

/**
 * Whether activation is worth offering.
 *
 * `PromotionService::activate` throws `PromotionActivationException` for a
 * promotion that is not a draft, which surfaces as a 422. This is a hint for
 * the button, never a guard — the server decides.
 */
export function canActivatePromotion(status: PromotionStatus | null): boolean {
  return status === PromotionStatus.DRAFT;
}
