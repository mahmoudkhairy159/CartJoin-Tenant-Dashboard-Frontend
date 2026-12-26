// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/NotificationCampaignStatus.php  (backed by int)

export const NotificationCampaignStatus = {
  DRAFT: 1,
  SCHEDULED: 2,
  PROCESSING: 3,
  CANCELLED: 4,
  COMPLETED: 5,
  PARTIAL: 6,
  FAILED: 7,
} as const;

export type NotificationCampaignStatus = (typeof NotificationCampaignStatus)[keyof typeof NotificationCampaignStatus];

export const NotificationCampaignStatusValues: readonly NotificationCampaignStatus[] = Object.values(NotificationCampaignStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NotificationCampaignStatusLabels: Record<NotificationCampaignStatus, string> = {
  [NotificationCampaignStatus.DRAFT]: 'Draft',
  [NotificationCampaignStatus.SCHEDULED]: 'Scheduled',
  [NotificationCampaignStatus.PROCESSING]: 'Processing',
  [NotificationCampaignStatus.CANCELLED]: 'Cancelled',
  [NotificationCampaignStatus.COMPLETED]: 'Completed',
  [NotificationCampaignStatus.PARTIAL]: 'Partial',
  [NotificationCampaignStatus.FAILED]: 'Failed',
};

export function isNotificationCampaignStatus(value: unknown): value is NotificationCampaignStatus {
  return (NotificationCampaignStatusValues as readonly unknown[]).includes(value);
}
