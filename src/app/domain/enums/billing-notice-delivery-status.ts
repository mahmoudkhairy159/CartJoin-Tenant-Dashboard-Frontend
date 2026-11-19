// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/BillingNoticeDeliveryStatus.php  (backed by int)

export const BillingNoticeDeliveryStatus = {
  PENDING: 1,
  SENDING: 2,
  SENT: 3,
  FAILED: 4,
  SKIPPED: 5,
  UNCERTAIN: 6,
} as const;

export type BillingNoticeDeliveryStatus = (typeof BillingNoticeDeliveryStatus)[keyof typeof BillingNoticeDeliveryStatus];

export const BillingNoticeDeliveryStatusValues: readonly BillingNoticeDeliveryStatus[] = Object.values(BillingNoticeDeliveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BillingNoticeDeliveryStatusLabels: Record<BillingNoticeDeliveryStatus, string> = {
  [BillingNoticeDeliveryStatus.PENDING]: 'Pending',
  [BillingNoticeDeliveryStatus.SENDING]: 'Sending',
  [BillingNoticeDeliveryStatus.SENT]: 'Sent',
  [BillingNoticeDeliveryStatus.FAILED]: 'Failed',
  [BillingNoticeDeliveryStatus.SKIPPED]: 'Skipped',
  [BillingNoticeDeliveryStatus.UNCERTAIN]: 'Uncertain',
};

export function isBillingNoticeDeliveryStatus(value: unknown): value is BillingNoticeDeliveryStatus {
  return (BillingNoticeDeliveryStatusValues as readonly unknown[]).includes(value);
}
