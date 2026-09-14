// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationAction.php  (backed by int)

export const NotificationAction = {
  CUSTOMER: 1,
  ORDER: 2,
  PAYMENT: 3,
  TENANT: 4,
  SYSTEM: 5,
} as const;

export type NotificationAction = (typeof NotificationAction)[keyof typeof NotificationAction];

export const NotificationActionValues: readonly NotificationAction[] = Object.values(NotificationAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationActionLabels: Record<NotificationAction, string> = {
  [NotificationAction.CUSTOMER]: 'Customer',
  [NotificationAction.ORDER]: 'Order',
  [NotificationAction.PAYMENT]: 'Payment',
  [NotificationAction.TENANT]: 'Tenant',
  [NotificationAction.SYSTEM]: 'System',
};

export function isNotificationAction(value: unknown): value is NotificationAction {
  return (NotificationActionValues as readonly unknown[]).includes(value);
}
