// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Webhook/App/Enums/WebhookAttemptTrigger.php  (backed by int)

export const WebhookAttemptTrigger = {
  AUTOMATIC: 1,
  MANUAL: 2,
  TEST: 3,
} as const;

export type WebhookAttemptTrigger = (typeof WebhookAttemptTrigger)[keyof typeof WebhookAttemptTrigger];

export const WebhookAttemptTriggerValues: readonly WebhookAttemptTrigger[] = Object.values(WebhookAttemptTrigger);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WebhookAttemptTriggerLabels: Record<WebhookAttemptTrigger, string> = {
  [WebhookAttemptTrigger.AUTOMATIC]: 'Automatic',
  [WebhookAttemptTrigger.MANUAL]: 'Manual',
  [WebhookAttemptTrigger.TEST]: 'Test',
};

export function isWebhookAttemptTrigger(value: unknown): value is WebhookAttemptTrigger {
  return (WebhookAttemptTriggerValues as readonly unknown[]).includes(value);
}
