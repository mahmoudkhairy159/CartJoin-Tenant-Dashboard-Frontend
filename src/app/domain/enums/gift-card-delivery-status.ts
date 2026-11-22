// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardDeliveryStatus.php  (backed by int)

export const GiftCardDeliveryStatus = {
  QUEUED: 1,
  SENDING: 2,
  SENT: 3,
  FAILED: 4,
  CANCELLED: 5,
} as const;

export type GiftCardDeliveryStatus = (typeof GiftCardDeliveryStatus)[keyof typeof GiftCardDeliveryStatus];

export const GiftCardDeliveryStatusValues: readonly GiftCardDeliveryStatus[] = Object.values(GiftCardDeliveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardDeliveryStatusLabels: Record<GiftCardDeliveryStatus, string> = {
  [GiftCardDeliveryStatus.QUEUED]: 'Queued',
  [GiftCardDeliveryStatus.SENDING]: 'Sending',
  [GiftCardDeliveryStatus.SENT]: 'Sent',
  [GiftCardDeliveryStatus.FAILED]: 'Failed',
  [GiftCardDeliveryStatus.CANCELLED]: 'Cancelled',
};

export function isGiftCardDeliveryStatus(value: unknown): value is GiftCardDeliveryStatus {
  return (GiftCardDeliveryStatusValues as readonly unknown[]).includes(value);
}
