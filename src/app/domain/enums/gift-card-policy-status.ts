// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e55ed88f. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardPolicyStatus.php  (backed by int)

export const GiftCardPolicyStatus = {
  ACTIVE: 1,
  INACTIVE: 2,
} as const;

export type GiftCardPolicyStatus = (typeof GiftCardPolicyStatus)[keyof typeof GiftCardPolicyStatus];

export const GiftCardPolicyStatusValues: readonly GiftCardPolicyStatus[] = Object.values(GiftCardPolicyStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardPolicyStatusLabels: Record<GiftCardPolicyStatus, string> = {
  [GiftCardPolicyStatus.ACTIVE]: 'Active',
  [GiftCardPolicyStatus.INACTIVE]: 'Inactive',
};

export function isGiftCardPolicyStatus(value: unknown): value is GiftCardPolicyStatus {
  return (GiftCardPolicyStatusValues as readonly unknown[]).includes(value);
}
