// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationTopic.php  (backed by string)

export const NotificationTopic = {
  TENANT: 'tenant',
  ROLE: 'role',
  USER_TYPE: 'user_type',
  SYSTEM: 'system',
  ALL_USERS: 'all_users',
} as const;

export type NotificationTopic = (typeof NotificationTopic)[keyof typeof NotificationTopic];

export const NotificationTopicValues: readonly NotificationTopic[] = Object.values(NotificationTopic);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationTopicLabels: Record<NotificationTopic, string> = {
  [NotificationTopic.TENANT]: 'Tenant',
  [NotificationTopic.ROLE]: 'Role',
  [NotificationTopic.USER_TYPE]: 'User Type',
  [NotificationTopic.SYSTEM]: 'System',
  [NotificationTopic.ALL_USERS]: 'All Users',
};

export function isNotificationTopic(value: unknown): value is NotificationTopic {
  return (NotificationTopicValues as readonly unknown[]).includes(value);
}
