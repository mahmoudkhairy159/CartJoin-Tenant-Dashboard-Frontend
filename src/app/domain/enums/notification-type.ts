// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationType.php  (backed by string)

export const NotificationType = {
  CUSTOM: 'custom',
  CUSTOMER_CREATED: 'customer_created',
  CUSTOMER_UPDATED: 'customer_updated',
  CUSTOMER_ACTIVATED: 'customer_activated',
  CUSTOMER_DEACTIVATED: 'customer_deactivated',
  TENANT_CREATED: 'tenant_created',
  TENANT_UPDATED: 'tenant_updated',
  PAYMENT_RECEIVED: 'payment_received',
  PAYMENT_FAILED: 'payment_failed',
  NEW_POLICY_UPDATE: 'new_policy_update',
  SYSTEM_ANNOUNCEMENT: 'system_announcement',
  SYSTEM_UPDATE: 'system_update',
} as const;

export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const NotificationTypeValues: readonly NotificationType[] = Object.values(NotificationType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationTypeLabels: Record<NotificationType, string> = {
  [NotificationType.CUSTOM]: 'Custom',
  [NotificationType.CUSTOMER_CREATED]: 'Customer Created',
  [NotificationType.CUSTOMER_UPDATED]: 'Customer Updated',
  [NotificationType.CUSTOMER_ACTIVATED]: 'Customer Activated',
  [NotificationType.CUSTOMER_DEACTIVATED]: 'Customer Deactivated',
  [NotificationType.TENANT_CREATED]: 'Tenant Created',
  [NotificationType.TENANT_UPDATED]: 'Tenant Updated',
  [NotificationType.PAYMENT_RECEIVED]: 'Payment Received',
  [NotificationType.PAYMENT_FAILED]: 'Payment Failed',
  [NotificationType.NEW_POLICY_UPDATE]: 'New Policy Update',
  [NotificationType.SYSTEM_ANNOUNCEMENT]: 'System Announcement',
  [NotificationType.SYSTEM_UPDATE]: 'System Update',
};

export function isNotificationType(value: unknown): value is NotificationType {
  return (NotificationTypeValues as readonly unknown[]).includes(value);
}
