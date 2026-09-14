// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyNotificationDeliveryStatus.php  (backed by int)

export const LoyaltyNotificationDeliveryStatus = {
  PENDING: 1,
  SENT: 2,
  FAILED: 3,
} as const;

export type LoyaltyNotificationDeliveryStatus = (typeof LoyaltyNotificationDeliveryStatus)[keyof typeof LoyaltyNotificationDeliveryStatus];

export const LoyaltyNotificationDeliveryStatusValues: readonly LoyaltyNotificationDeliveryStatus[] = Object.values(LoyaltyNotificationDeliveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyNotificationDeliveryStatusLabels: Record<LoyaltyNotificationDeliveryStatus, string> = {
  [LoyaltyNotificationDeliveryStatus.PENDING]: 'Pending',
  [LoyaltyNotificationDeliveryStatus.SENT]: 'Sent',
  [LoyaltyNotificationDeliveryStatus.FAILED]: 'Failed',
};

export function isLoyaltyNotificationDeliveryStatus(value: unknown): value is LoyaltyNotificationDeliveryStatus {
  return (LoyaltyNotificationDeliveryStatusValues as readonly unknown[]).includes(value);
}
