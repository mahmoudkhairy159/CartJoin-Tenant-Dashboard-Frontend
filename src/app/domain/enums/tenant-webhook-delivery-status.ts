// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Webhook/App/Enums/TenantWebhookDeliveryStatus.php  (backed by int)

export const TenantWebhookDeliveryStatus = {
  PENDING: 1,
  DELIVERED: 2,
  FAILED: 3,
  EXHAUSTED: 4,
  CANCELLED: 5,
} as const;

export type TenantWebhookDeliveryStatus = (typeof TenantWebhookDeliveryStatus)[keyof typeof TenantWebhookDeliveryStatus];

export const TenantWebhookDeliveryStatusValues: readonly TenantWebhookDeliveryStatus[] = Object.values(TenantWebhookDeliveryStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const TenantWebhookDeliveryStatusLabels: Record<TenantWebhookDeliveryStatus, string> = {
  [TenantWebhookDeliveryStatus.PENDING]: 'Pending',
  [TenantWebhookDeliveryStatus.DELIVERED]: 'Delivered',
  [TenantWebhookDeliveryStatus.FAILED]: 'Failed',
  [TenantWebhookDeliveryStatus.EXHAUSTED]: 'Exhausted',
  [TenantWebhookDeliveryStatus.CANCELLED]: 'Cancelled',
};

export function isTenantWebhookDeliveryStatus(value: unknown): value is TenantWebhookDeliveryStatus {
  return (TenantWebhookDeliveryStatusValues as readonly unknown[]).includes(value);
}
