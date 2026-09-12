import { TenantWebhookDeliveryStatus } from '@domain/enums/tenant-webhook-delivery-status';
import { WebhookAttemptTrigger } from '@domain/enums/webhook-attempt-trigger';

/**
 * Webhooks — `Modules/Webhook`, the store's own outbound subscriptions and
 * their delivery log.
 *
 * Four things here are unlike the rest of this surface:
 *
 * 1. **The secret is shown once and never again.** It is returned only by
 *    `POST /webhooks` and `POST /webhooks/{id}/rotate-secret`, alongside the
 *    webhook; `TenantWebhookResource` carries `secret_last_rotated_at` but no
 *    secret. A caller that loses it must rotate.
 * 2. **Statuses and triggers arrive as enum *names*, not values.** Both
 *    resources serialise `$this->status?->name` — so `"DELIVERED"`, not `2`.
 *    The names are derived from the generated enums below rather than typed
 *    out, so a backend rename breaks the build instead of the screen.
 * 3. **A delivery is addressed by its `public_id`.** That is what the resource
 *    returns as `id`, and the lookup matches a numeric id *or* a `public_id` —
 *    so the opaque string is the safe identifier to route on.
 * 4. **Test and retry answer 202 with the delivery**, not with a result: the
 *    send is queued, so the outcome only appears on a later read.
 */

/** The delivery-status names the wire uses, derived from the generated enum. */
export const WEBHOOK_DELIVERY_STATUS_NAMES = Object.keys(
  TenantWebhookDeliveryStatus,
) as readonly WebhookDeliveryStatusName[];

export type WebhookDeliveryStatusName = keyof typeof TenantWebhookDeliveryStatus;

/** The attempt-trigger names, likewise. */
export type WebhookAttemptTriggerName = keyof typeof WebhookAttemptTrigger;

/**
 * `WebhookEventCatalog::SUBSCRIBABLE`, the 16 events a store may subscribe to.
 *
 * ⚠️ **Carried client-side because nothing exposes it.** The catalogue is a
 * PHP `const` array in `App/Support`, not an enum — so the type generator does
 * not see it — and no route on any guard returns it. `events.*` is validated
 * with `Rule::in(...)`, so an unknown string is a 422 on the `events.N` key.
 * A `GET /webhooks/events` endpoint is proposed in `backend-patches/`; until it
 * exists this list is the only copy, and it must be re-checked against
 * `WebhookEventCatalog` whenever the backend moves.
 */
export const WEBHOOK_SUBSCRIBABLE_EVENTS = [
  'order.placed',
  'order.confirmed',
  'order.status_changed',
  'order.cancelled',
  'order.delivered',
  'payment.succeeded',
  'payment.failed',
  'payment.refunded',
  'shipment.dispatched',
  'shipment.delivered',
  'shipment.status_changed',
  'inventory.low_stock',
  'review.published',
  'return.approved',
  'return.refunded',
  'user.registered',
] as const;

export type WebhookEvent = (typeof WEBHOOK_SUBSCRIBABLE_EVENTS)[number];

export interface Webhook {
  id: number;
  url: string | null;
  /** Always an array on the wire (`$this->events ?? []`). */
  events: readonly string[];
  is_active: number | null;
  /** Derived from `blocked_at`: the platform stopped delivering to this URL. */
  is_blocked: boolean;
  block_reason: string | null;
  consecutive_failures: number;
  failure_started_at: string | null;
  disabled_at: string | null;
  secret_last_rotated_at: string | null;
  last_triggered_at: string | null;
  last_status_code: number | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * What `POST /webhooks` and `POST /webhooks/{id}/rotate-secret` answer: the
 * webhook **and** the plaintext secret, which appears in no other response.
 */
export interface WebhookWithSecret {
  webhook: Webhook;
  secret: string;
}

export interface WebhookDeliveryAttempt {
  id: number;
  attempt_number: number;
  /** An enum *name*: `AUTOMATIC`, `MANUAL` or `TEST`. */
  trigger: WebhookAttemptTriggerName | string | null;
  requested_by_type: string | null;
  requested_by_id: number | null;
  http_status_code: number | null;
  response_body: string | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface WebhookDelivery {
  /** The `public_id`, not the row id — an opaque string. */
  id: string;
  event_type: string | null;
  schema_version: number;
  occurred_at: string | null;
  payload: Record<string, unknown> | null;
  /** An enum *name*: `PENDING`, `DELIVERED`, `FAILED`, `EXHAUSTED`, `CANCELLED`. */
  status: WebhookDeliveryStatusName | string | null;
  http_status_code: number | null;
  response_body: string | null;
  last_error: string | null;
  attempt_count: number;
  manual_replay_count: number;
  next_retry_at: string | null;
  delivered_at: string | null;
  exhausted_at: string | null;
  /** Present only on `show`, which eager-loads them. */
  attempts?: readonly WebhookDeliveryAttempt[];
  created_at: string | null;
}

/**
 * `StoreWebhookRequest`.
 *
 * `url` must be **https** (`url:https`) and additionally passes
 * `SubscriberUrlValidator`, which rejects private and loopback hosts — that
 * failure is reported on the `url` key like any other. `tenant_id`, `secret`,
 * `blocked_at` and `failure_started_at` are `prohibited`: sending any of them
 * is a 422, not a silently ignored field.
 */
export interface WebhookCreatePayload {
  url: string;
  /** At least one, `distinct`, each from the catalogue. */
  events: readonly string[];
  is_active?: 0 | 1;
}

/** `UpdateWebhookRequest` — the same three keys, all `sometimes`. */
export interface WebhookUpdatePayload {
  url?: string;
  events?: readonly string[];
  is_active?: 0 | 1;
}

export const WEBHOOK_URL_MAX_LENGTH = 2048;

/** `WebhookEventCatalog::MAX_AUTOMATIC_ATTEMPTS`. */
export const WEBHOOK_MAX_AUTOMATIC_ATTEMPTS = 6;

/**
 * `TenantWebhook::isDeliverable()` — active and not blocked.
 *
 * A blocked webhook is blocked *by the platform*, and nothing on this guard
 * can unblock it: `blocked_at` is `prohibited` on both write requests. The
 * screens therefore explain the state rather than offering a control.
 */
export function isWebhookDeliverable(webhook: Webhook): boolean {
  return webhook.is_active === 1 && !webhook.is_blocked;
}

/**
 * The statuses `WebhookService::retryForTenant` will replay: a failed,
 * exhausted **or already delivered** delivery. A pending or cancelled one is
 * refused — and the refusal is a **404**, indistinguishable from a delivery
 * that does not exist, so the control is hidden rather than left to fail.
 */
export const WEBHOOK_RETRYABLE_STATUSES: readonly WebhookDeliveryStatusName[] = [
  'FAILED',
  'EXHAUSTED',
  'DELIVERED',
];

export function canRetryDelivery(
  delivery: Pick<WebhookDelivery, 'status'>,
  webhook: Webhook | null,
): boolean {
  if (!webhook || !isWebhookDeliverable(webhook)) {
    return false;
  }

  return WEBHOOK_RETRYABLE_STATUSES.includes(delivery.status as WebhookDeliveryStatusName);
}
