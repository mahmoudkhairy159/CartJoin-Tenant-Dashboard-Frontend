import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
  NotificationChannel,
  NotificationStatus,
} from '../models/notification.model';

/**
 * Labels and variants for the inbox.
 *
 * `channel` and `status` are **not** PHP enums — they are plain lowercase
 * strings validated with `Rule::in(...)` — so the codegen emits nothing for
 * them and the label maps are keyed by those strings.
 */
export function notificationChannelLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    NOTIFICATION_CHANNELS.map((channel: NotificationChannel) => [
      channel,
      i18n.instant(`notifications.channel.${channel}`),
    ]),
  );
}

export function notificationStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    NOTIFICATION_STATUSES.map((status: NotificationStatus) => [
      status,
      i18n.instant(`notifications.status.${status}`),
    ]),
  );
}

/**
 * A failed delivery is the row worth acting on; `pending` is in flight.
 *
 * The status describes the **delivery**, not the message: an in-app
 * notification the reader can see may still be `pending` for its email twin.
 */
export function notificationStatusVariant(
  status: NotificationStatus | string | null | undefined,
): StatusChipVariant {
  switch (status) {
    case 'sent':
      return 'success';
    case 'failed':
      return 'danger';
    case 'pending':
      return 'warning';
    default:
      return 'muted';
  }
}

/** Channel labels for a subscription's chip row, in catalogue order. */
export function describeChannels(
  channels: readonly string[] | null | undefined,
  labels: Record<string, string>,
  fallback: string,
): string {
  if (!channels || channels.length === 0) {
    return fallback;
  }

  return channels.map((channel) => labels[channel] ?? channel).join(' · ');
}
