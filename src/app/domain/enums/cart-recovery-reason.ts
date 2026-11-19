// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Cart/App/Enums/CartRecoveryReason.php  (backed by int)

export const CartRecoveryReason = {
  DISABLED: 1,
  SOURCE_TEST: 2,
  CART_MISSING: 3,
  CART_CHANGED: 4,
  CART_EMPTY: 5,
  CART_EXPIRED: 6,
  ACCOUNT_INELIGIBLE: 7,
  RELATIONSHIP_INELIGIBLE: 8,
  CONSENT_MISSING: 9,
  NOTICE_CHANGED: 10,
  CONTACT_UNVERIFIED: 11,
  CONTACT_CHANGED: 12,
  PURCHASE_OBSERVED: 13,
  FREQUENCY_LIMIT: 14,
  TRANSPORT_UNAVAILABLE: 15,
  ATTEMPT_FAILED: 16,
  DEADLINE: 17,
  STORE_INELIGIBLE: 18,
  CART_UNAVAILABLE: 19,
} as const;

export type CartRecoveryReason = (typeof CartRecoveryReason)[keyof typeof CartRecoveryReason];

export const CartRecoveryReasonValues: readonly CartRecoveryReason[] = Object.values(CartRecoveryReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CartRecoveryReasonLabels: Record<CartRecoveryReason, string> = {
  [CartRecoveryReason.DISABLED]: 'Disabled',
  [CartRecoveryReason.SOURCE_TEST]: 'Source Test',
  [CartRecoveryReason.CART_MISSING]: 'Cart Missing',
  [CartRecoveryReason.CART_CHANGED]: 'Cart Changed',
  [CartRecoveryReason.CART_EMPTY]: 'Cart Empty',
  [CartRecoveryReason.CART_EXPIRED]: 'Cart Expired',
  [CartRecoveryReason.ACCOUNT_INELIGIBLE]: 'Account Ineligible',
  [CartRecoveryReason.RELATIONSHIP_INELIGIBLE]: 'Relationship Ineligible',
  [CartRecoveryReason.CONSENT_MISSING]: 'Consent Missing',
  [CartRecoveryReason.NOTICE_CHANGED]: 'Notice Changed',
  [CartRecoveryReason.CONTACT_UNVERIFIED]: 'Contact Unverified',
  [CartRecoveryReason.CONTACT_CHANGED]: 'Contact Changed',
  [CartRecoveryReason.PURCHASE_OBSERVED]: 'Purchase Observed',
  [CartRecoveryReason.FREQUENCY_LIMIT]: 'Frequency Limit',
  [CartRecoveryReason.TRANSPORT_UNAVAILABLE]: 'Transport Unavailable',
  [CartRecoveryReason.ATTEMPT_FAILED]: 'Attempt Failed',
  [CartRecoveryReason.DEADLINE]: 'Deadline',
  [CartRecoveryReason.STORE_INELIGIBLE]: 'Store Ineligible',
  [CartRecoveryReason.CART_UNAVAILABLE]: 'Cart Unavailable',
};

export function isCartRecoveryReason(value: unknown): value is CartRecoveryReason {
  return (CartRecoveryReasonValues as readonly unknown[]).includes(value);
}
