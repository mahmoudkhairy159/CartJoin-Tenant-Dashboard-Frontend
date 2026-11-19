// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Notification/App/Enums/MarketingTestAcceptanceKind.php  (backed by int)

export const MarketingTestAcceptanceKind = {
  EMAIL_TEST: 1,
  CART_SMS_TEST: 2,
  REVIEW_INBOX: 3,
  REVIEW_SMS_TEST: 4,
} as const;

export type MarketingTestAcceptanceKind = (typeof MarketingTestAcceptanceKind)[keyof typeof MarketingTestAcceptanceKind];

export const MarketingTestAcceptanceKindValues: readonly MarketingTestAcceptanceKind[] = Object.values(MarketingTestAcceptanceKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MarketingTestAcceptanceKindLabels: Record<MarketingTestAcceptanceKind, string> = {
  [MarketingTestAcceptanceKind.EMAIL_TEST]: 'Email Test',
  [MarketingTestAcceptanceKind.CART_SMS_TEST]: 'Cart Sms Test',
  [MarketingTestAcceptanceKind.REVIEW_INBOX]: 'Review Inbox',
  [MarketingTestAcceptanceKind.REVIEW_SMS_TEST]: 'Review Sms Test',
};

export function isMarketingTestAcceptanceKind(value: unknown): value is MarketingTestAcceptanceKind {
  return (MarketingTestAcceptanceKindValues as readonly unknown[]).includes(value);
}
