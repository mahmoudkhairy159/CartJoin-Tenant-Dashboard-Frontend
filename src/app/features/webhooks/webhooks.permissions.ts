import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Webhook/config/tenant_acl.php` — **seven** keys across two
 * resources, and the split is unusually fine-grained:
 *
 * - `webhooks.test` is its own key, separate from `.update`: sending a test
 *   payload to a live endpoint is a side effect, not an edit.
 * - `webhooks.update` covers **rotating the secret** as well as editing, so a
 *   role that may change the URL may also invalidate the signing secret.
 * - deliveries have their own pair: `webhook-deliveries.show` gates the log
 *   (both the list and one delivery) and `webhook-deliveries.retry` gates a
 *   manual replay.
 */
export const WEBHOOK_PERMISSIONS = {
  show: 'webhooks.show',
  create: 'webhooks.create',
  /** Edit **and** rotate the secret. */
  update: 'webhooks.update',
  destroy: 'webhooks.destroy',
  /** Send a test payload. */
  test: 'webhooks.test',
} as const satisfies Record<string, PermissionKey>;

export const WEBHOOK_DELIVERY_PERMISSIONS = {
  show: 'webhook-deliveries.show',
  retry: 'webhook-deliveries.retry',
} as const satisfies Record<string, PermissionKey>;
