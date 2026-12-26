// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationDeliveryChannel.php  (backed by int)

export const NotificationDeliveryChannel = {
  DATABASE: 1,
  EMAIL: 2,
  SMS: 3,
  FCM: 4,
} as const;

export type NotificationDeliveryChannel = (typeof NotificationDeliveryChannel)[keyof typeof NotificationDeliveryChannel];

export const NotificationDeliveryChannelValues: readonly NotificationDeliveryChannel[] = Object.values(NotificationDeliveryChannel);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationDeliveryChannelLabels: Record<NotificationDeliveryChannel, string> = {
  [NotificationDeliveryChannel.DATABASE]: 'Database',
  [NotificationDeliveryChannel.EMAIL]: 'Email',
  [NotificationDeliveryChannel.SMS]: 'Sms',
  [NotificationDeliveryChannel.FCM]: 'Fcm',
};

export function isNotificationDeliveryChannel(value: unknown): value is NotificationDeliveryChannel {
  return (NotificationDeliveryChannelValues as readonly unknown[]).includes(value);
}
