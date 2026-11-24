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

export interface WebhookEventCatalog {
  events: readonly { name: string; schema_version: number; example_data: Record<string, unknown> }[];
  delivery: { max_automatic_attempts: number; replay_retention_days: number };
}

export interface WebhookMetrics {
  attempts_24h: number;
  success_rate_24h: number | null;
  average_duration_ms_24h: number | null;
  backlog: number;
  overdue: number;
}

export interface WebhookRecoveryEntry {
  id: string;
  event_id: string;
  webhook_id: number;
  endpoint: string | null;
  endpoint_available: boolean;
  event_type: string;
  occurred_at: string;
  replay_until: string | null;
  status: WebhookDeliveryStatusName;
  retry_eligible: boolean;
  references: Partial<Record<string, number | number[]>>;
}

export interface Webhook {
  id: number;
  name?: string | null;
  needs_verification?: boolean;
  verified_at?: string | null;
  url: string | null;
  /** Always an array on the wire (`$this->events ?? []`). */
  events: readonly string[];
  is_active: number | null;
  destination_generation?: number;
  /** Derived from `blocked_at`: the platform stopped delivering to this URL. */
  is_blocked: boolean;
  block_reason: string | null;
  consecutive_failures: number;
  failure_started_at: string | null;
  disabled_at: string | null;
  secret_last_rotated_at: string | null;
  secret_version?: number;
  previous_secret_expires_at?: string | null;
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
  destination_origin?: string | null;
  duration_ms?: number | null;
  failure_code?: string | null;
  signed_at?: string | null;
  signing_key_version?: number | null;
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
  destination_generation?: number | null;
  cancellation_reason?: string | null;
  replay_until?: string | null;
  payload_purged_at?: string | null;
  is_overdue?: boolean;
  retry_eligible?: boolean;
  replay_request?: { id: string; status: WebhookDeliveryStatusName; error: string | null } | null;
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
  name?: string | null;
  url: string;
  /** At least one, `distinct`, each from the catalogue. */
  events: readonly string[];
  is_active?: 0 | 1;
}

/** `UpdateWebhookRequest` — the same three keys, all `sometimes`. */
export interface WebhookUpdatePayload {
  name?: string | null;
  url?: string;
  events?: readonly string[];
  is_active?: 0 | 1;
}

export const WEBHOOK_URL_MAX_LENGTH = 2048;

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
 * exhausted or already delivered delivery on the current destination generation.
 * An owned but ineligible delivery returns 409. A missing or foreign delivery returns 404.
 */
export const WEBHOOK_RETRYABLE_STATUSES: readonly WebhookDeliveryStatusName[] = [
  'FAILED',
  'EXHAUSTED',
  'DELIVERED',
];

export function canRetryDelivery(
  delivery: Pick<WebhookDelivery, 'status'> &
    Partial<Pick<WebhookDelivery, 'destination_generation' | 'event_type' | 'schema_version' | 'replay_request' | 'replay_until' | 'payload_purged_at' | 'retry_eligible'>>,
  webhook: Webhook | null,
): boolean {
  if (!webhook || !isWebhookDeliverable(webhook)) {
    return false;
  }

  if (
    delivery.retry_eligible === false ||
    delivery.replay_request?.status === 'PENDING' ||
    !!delivery.payload_purged_at ||
    (!!delivery.replay_until && Date.parse(delivery.replay_until) <= Date.now()) ||
    (delivery.destination_generation !== undefined &&
      delivery.destination_generation !== webhook.destination_generation) ||
    (delivery.event_type === 'review.published' && (delivery.schema_version ?? 0) < 2)
  ) {
    return false;
  }

  return WEBHOOK_RETRYABLE_STATUSES.includes(delivery.status as WebhookDeliveryStatusName);
}
