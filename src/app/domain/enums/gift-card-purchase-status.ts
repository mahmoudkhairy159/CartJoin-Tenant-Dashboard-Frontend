// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardPurchaseStatus.php  (backed by int)

export const GiftCardPurchaseStatus = {
  PENDING_PAYMENT: 1,
  ACTIVE: 2,
  CANCELLED: 3,
  REFUNDED: 4,
  REVIEW: 5,
  REFUND_PENDING: 6,
  REVERSED: 7,
} as const;

export type GiftCardPurchaseStatus = (typeof GiftCardPurchaseStatus)[keyof typeof GiftCardPurchaseStatus];

export const GiftCardPurchaseStatusValues: readonly GiftCardPurchaseStatus[] = Object.values(GiftCardPurchaseStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardPurchaseStatusLabels: Record<GiftCardPurchaseStatus, string> = {
  [GiftCardPurchaseStatus.PENDING_PAYMENT]: 'Pending Payment',
  [GiftCardPurchaseStatus.ACTIVE]: 'Active',
  [GiftCardPurchaseStatus.CANCELLED]: 'Cancelled',
  [GiftCardPurchaseStatus.REFUNDED]: 'Refunded',
  [GiftCardPurchaseStatus.REVIEW]: 'Review',
  [GiftCardPurchaseStatus.REFUND_PENDING]: 'Refund Pending',
  [GiftCardPurchaseStatus.REVERSED]: 'Reversed',
};

export function isGiftCardPurchaseStatus(value: unknown): value is GiftCardPurchaseStatus {
  return (GiftCardPurchaseStatusValues as readonly unknown[]).includes(value);
}
