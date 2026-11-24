import { I18nService } from '@core/i18n/i18n.service';
import { Webhook, WebhookDeliveryStatusName } from '@domain/models/webhook.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Labels and variants for the webhook screens.
 *
 * Delivery statuses and attempt triggers arrive as enum **names**, so the
 * label maps are keyed by name rather than by the int the rest of this surface
 * uses.
 */
export function deliveryStatusLabels(i18n: I18nService): Record<string, string> {
  return {
    PENDING: i18n.instant('webhooks.deliveryStatuses.pending'),
    DELIVERED: i18n.instant('webhooks.deliveryStatuses.delivered'),
    FAILED: i18n.instant('webhooks.deliveryStatuses.failed'),
    EXHAUSTED: i18n.instant('webhooks.deliveryStatuses.exhausted'),
    CANCELLED: i18n.instant('webhooks.deliveryStatuses.cancelled'),
  };
}

export function deliveryStatusVariant(
  status: WebhookDeliveryStatusName | string | null | undefined,
): StatusChipVariant {
  return statusTone(status, {
    positive: ['DELIVERED'],
    negative: ['FAILED', 'EXHAUSTED'],
    inactive: ['CANCELLED'],
  });
}

export function attemptTriggerLabels(i18n: I18nService): Record<string, string> {
  return {
    AUTOMATIC: i18n.instant('webhooks.triggers.automatic'),
    MANUAL: i18n.instant('webhooks.triggers.manual'),
    TEST: i18n.instant('webhooks.triggers.test'),
  };
}

/**
 * One chip for the three states a subscription can be in, because they are not
 * independent: a blocked webhook stays blocked whatever `is_active` says, and
 * that is the state an operator needs to see first.
 */
export type WebhookHealth = 'blocked' | 'autoDisabled' | 'inactive' | 'failing' | 'healthy';

export function webhookHealth(webhook: Webhook): WebhookHealth {
  if (webhook.is_blocked) {
    return 'blocked';
  }
  if (webhook.disabled_at) {
    return 'autoDisabled';
  }
  if (webhook.is_active !== 1) {
    return 'inactive';
  }
  // `failure_started_at` is set on the first failure and cleared on success,
  // so a non-zero streak is current rather than historical.
  return webhook.consecutive_failures > 0 ? 'failing' : 'healthy';
}

export function webhookHealthLabels(i18n: I18nService): Record<string, string> {
  return {
    blocked: i18n.instant('webhooks.health.blocked'),
    autoDisabled: i18n.instant('webhooks.health.autoDisabled'),
    inactive: i18n.instant('webhooks.health.inactive'),
    failing: i18n.instant('webhooks.health.failing'),
    healthy: i18n.instant('webhooks.health.healthy'),
  };
}

export function webhookHealthVariant(health: WebhookHealth): StatusChipVariant {
  return statusTone(health, {
    positive: ['healthy'],
    pending: ['failing'],
    negative: ['blocked', 'autoDisabled'],
    inactive: ['inactive'],
  });
}

/** An HTTP status reads better with its class: 2xx good, 4xx/5xx not. */
export function httpStatusVariant(code: number | null | undefined): StatusChipVariant {
  if (code === null || code === undefined) {
    return 'muted';
  }
  return code >= 200 && code < 300 ? 'success' : 'danger';
}
