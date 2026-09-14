// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardTransactionType.php  (backed by int)

export const GiftCardTransactionType = {
  ACTIVATION_CREDIT: 1,
  COMPENSATORY_CREDIT: 2,
  REDEMPTION_DEBIT: 3,
  RESTORATION_CREDIT: 4,
  ADJUSTMENT_CREDIT: 5,
  ADJUSTMENT_DEBIT: 6,
  EXPIRY_DEBIT: 7,
  CANCELLATION_DEBIT: 8,
} as const;

export type GiftCardTransactionType = (typeof GiftCardTransactionType)[keyof typeof GiftCardTransactionType];

export const GiftCardTransactionTypeValues: readonly GiftCardTransactionType[] = Object.values(GiftCardTransactionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardTransactionTypeLabels: Record<GiftCardTransactionType, string> = {
  [GiftCardTransactionType.ACTIVATION_CREDIT]: 'Activation Credit',
  [GiftCardTransactionType.COMPENSATORY_CREDIT]: 'Compensatory Credit',
  [GiftCardTransactionType.REDEMPTION_DEBIT]: 'Redemption Debit',
  [GiftCardTransactionType.RESTORATION_CREDIT]: 'Restoration Credit',
  [GiftCardTransactionType.ADJUSTMENT_CREDIT]: 'Adjustment Credit',
  [GiftCardTransactionType.ADJUSTMENT_DEBIT]: 'Adjustment Debit',
  [GiftCardTransactionType.EXPIRY_DEBIT]: 'Expiry Debit',
  [GiftCardTransactionType.CANCELLATION_DEBIT]: 'Cancellation Debit',
};

export function isGiftCardTransactionType(value: unknown): value is GiftCardTransactionType {
  return (GiftCardTransactionTypeValues as readonly unknown[]).includes(value);
}
