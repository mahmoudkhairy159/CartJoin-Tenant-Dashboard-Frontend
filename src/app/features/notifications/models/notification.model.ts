import { NotificationType } from '@domain/enums/notification-type';

/**
 * `channel` and `status` are **not** PHP enum classes — the codegen therefore
 * emits nothing for them and they are hand-written here (the only two
 * hand-written unions in the feature).
 *
 * Sources, both on the tenant surface:
 * - channel: `Modules/Notification/App/Http/Requests/User/TopicSubscriptionRequest`
 *   `Rule::in(['database','email','sms','fcm'])`.
 * - status: `NotificationIndexRequest` `Rule::in(['pending','sent','failed'])`.
 *
 * Both arrive on the wire as plain lowercase strings, never as ints.
 */
export const NOTIFICATION_CHANNELS = ['database', 'email', 'sms', 'fcm'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['pending', 'sent', 'failed'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** The topic a notification was published under, when it came from one. */
export interface NotificationTopicRef {
  id: number;
  key: string;
  name?: string | null;
}

/**
 * One inbox row.
 *
 * `Modules/Notification/App/resources/Shared/Notification/NotificationResource.php`,
 * shared with the customer guard. `type` is a plain string, `data` is always
 * present, and `is_read` is precomputed — there is no `target`, `user_type` or
 * `is_broadcast`, because every row already belongs to the reader.
 *
 * The name keeps the `My` prefix from the platform-admin dashboard, where it
 * distinguished "my inbox" from "everyone's notifications". Here there is only
 * one collection and it is always the reader's own; the prefix is kept so the
 * shared bell component ports across unchanged.
 */
export interface NotificationUnreadCount {
  unread_count: number;
}

export interface MyNotification {
  action_url?: string | null;
  category?: string;
  id: number;
  title: string;
  message: string;
  type: NotificationType | string | null;
  channel: NotificationChannel | string;
  status: NotificationStatus | string;
  data: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  sent_at: string | null;
  created_at: string | null;
  topic?: NotificationTopicRef;
}

/** `markAllAsRead` returns how many rows it flipped. */
export interface MarkAllAsReadResult {
  unread_count?: number;
  count: number;
}

/**
 * One subscribable topic from `GET /notifications/topics`.
 *
 * The endpoint returns `{ items: [...] }` — a plain object, not a paginated
 * collection.
 */
export interface NotificationTopic {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  channels?: readonly NotificationChannel[];
  is_active?: boolean;
}

/** One row of `GET /notifications/subscriptions`, also `{ items: [...] }`. */
export interface NotificationSubscription {
  topic_key: string;
  topic?: NotificationTopic;
  channels: readonly NotificationChannel[];
  subscribed_at?: string | null;
}

/**
 * `TopicSubscriptionRequest` — `topic_key` required, `channels` optional
 * (omitting it accepts the topic's defaults).
 */
export interface TopicSubscriptionPayload {
  topic_key: string;
  channels?: readonly NotificationChannel[];
}

/** `TopicUnsubscriptionRequest` — `topic_key` only. */
export interface TopicUnsubscriptionPayload {
  topic_key: string;
}

/**
 * Both subscribe and unsubscribe echo the service result.
 *
 * The two booleans make the calls idempotent from the caller's side: a repeated
 * subscribe is a success carrying `was_already_subscribed: true`, not an error,
 * and the backend picks its message from exactly that flag.
 */
export interface TopicSubscriptionResult {
  topic_key?: string;
  channels?: readonly NotificationChannel[];
  was_already_subscribed?: boolean;
  was_subscribed?: boolean;
}
