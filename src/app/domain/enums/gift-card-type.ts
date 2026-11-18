// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 3d9077be. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardType.php  (backed by int)

export const GiftCardType = {
  PURCHASED: 1,
  COMPENSATORY: 2,
} as const;

export type GiftCardType = (typeof GiftCardType)[keyof typeof GiftCardType];

export const GiftCardTypeValues: readonly GiftCardType[] = Object.values(GiftCardType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardTypeLabels: Record<GiftCardType, string> = {
  [GiftCardType.PURCHASED]: 'Purchased',
  [GiftCardType.COMPENSATORY]: 'Compensatory',
};

export function isGiftCardType(value: unknown): value is GiftCardType {
  return (GiftCardTypeValues as readonly unknown[]).includes(value);
}
