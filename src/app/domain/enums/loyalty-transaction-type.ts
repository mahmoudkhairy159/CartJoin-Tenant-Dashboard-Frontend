// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyTransactionType.php  (backed by int)

export const LoyaltyTransactionType = {
  PURCHASE_EARN: 1,
  FIRST_ORDER_BONUS: 2,
  REFERRAL_BONUS: 3,
  BIRTHDAY_BONUS: 4,
  REVIEW_BONUS: 5,
  CAMPAIGN_BONUS: 6,
  MANUAL_CREDIT: 7,
  MANUAL_DEBIT: 8,
  REDEMPTION_DEBIT: 9,
  REDEMPTION_RESTORE: 10,
  EARN_REVERSAL: 11,
  EXPIRY_DEBIT: 12,
  TIER_ADJUSTMENT: 13,
  MIGRATION_CREDIT: 14,
  MIGRATION_DEBIT: 15,
} as const;

export type LoyaltyTransactionType = (typeof LoyaltyTransactionType)[keyof typeof LoyaltyTransactionType];

export const LoyaltyTransactionTypeValues: readonly LoyaltyTransactionType[] = Object.values(LoyaltyTransactionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyTransactionTypeLabels: Record<LoyaltyTransactionType, string> = {
  [LoyaltyTransactionType.PURCHASE_EARN]: 'Purchase Earn',
  [LoyaltyTransactionType.FIRST_ORDER_BONUS]: 'First Order Bonus',
  [LoyaltyTransactionType.REFERRAL_BONUS]: 'Referral Bonus',
  [LoyaltyTransactionType.BIRTHDAY_BONUS]: 'Birthday Bonus',
  [LoyaltyTransactionType.REVIEW_BONUS]: 'Review Bonus',
  [LoyaltyTransactionType.CAMPAIGN_BONUS]: 'Campaign Bonus',
  [LoyaltyTransactionType.MANUAL_CREDIT]: 'Manual Credit',
  [LoyaltyTransactionType.MANUAL_DEBIT]: 'Manual Debit',
  [LoyaltyTransactionType.REDEMPTION_DEBIT]: 'Redemption Debit',
  [LoyaltyTransactionType.REDEMPTION_RESTORE]: 'Redemption Restore',
  [LoyaltyTransactionType.EARN_REVERSAL]: 'Earn Reversal',
  [LoyaltyTransactionType.EXPIRY_DEBIT]: 'Expiry Debit',
  [LoyaltyTransactionType.TIER_ADJUSTMENT]: 'Tier Adjustment',
  [LoyaltyTransactionType.MIGRATION_CREDIT]: 'Migration Credit',
  [LoyaltyTransactionType.MIGRATION_DEBIT]: 'Migration Debit',
};

export function isLoyaltyTransactionType(value: unknown): value is LoyaltyTransactionType {
  return (LoyaltyTransactionTypeValues as readonly unknown[]).includes(value);
}
