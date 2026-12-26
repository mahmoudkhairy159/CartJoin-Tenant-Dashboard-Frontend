// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationDeliveryStatus.php  (backed by int)

export const NotificationDeliveryStatus = {
  PENDING: 1,
  PROCESSING: 2,
  ACCEPTED: 3,
  RETRY: 4,
  FAILED: 5,
  SUPPRESSED: 6,
  UNKNOWN: 7,
  CANCELLED: 8,
  PARTIAL: 9,
  ACCEPTED_TEST: 10,
} as const;

export type NotificationDeliveryStatus = (typeof NotificationDeliveryStatus)[keyof typeof NotificationDeliveryStatus];

export const NotificationDeliveryStatusValues: readonly NotificationDeliveryStatus[] = Object.values(NotificationDeliveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationDeliveryStatusLabels: Record<NotificationDeliveryStatus, string> = {
  [NotificationDeliveryStatus.PENDING]: 'Pending',
  [NotificationDeliveryStatus.PROCESSING]: 'Processing',
  [NotificationDeliveryStatus.ACCEPTED]: 'Accepted',
  [NotificationDeliveryStatus.RETRY]: 'Retry',
  [NotificationDeliveryStatus.FAILED]: 'Failed',
  [NotificationDeliveryStatus.SUPPRESSED]: 'Suppressed',
  [NotificationDeliveryStatus.UNKNOWN]: 'Unknown',
  [NotificationDeliveryStatus.CANCELLED]: 'Cancelled',
  [NotificationDeliveryStatus.PARTIAL]: 'Partial',
  [NotificationDeliveryStatus.ACCEPTED_TEST]: 'Accepted Test',
};

export function isNotificationDeliveryStatus(value: unknown): value is NotificationDeliveryStatus {
  return (NotificationDeliveryStatusValues as readonly unknown[]).includes(value);
}
