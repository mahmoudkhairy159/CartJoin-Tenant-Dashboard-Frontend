// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardCaseKind.php  (backed by int)

export const GiftCardCaseKind = {
  RECONCILIATION: 1,
  SECURITY: 2,
} as const;

export type GiftCardCaseKind = (typeof GiftCardCaseKind)[keyof typeof GiftCardCaseKind];

export const GiftCardCaseKindValues: readonly GiftCardCaseKind[] = Object.values(GiftCardCaseKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardCaseKindLabels: Record<GiftCardCaseKind, string> = {
  [GiftCardCaseKind.RECONCILIATION]: 'Reconciliation',
  [GiftCardCaseKind.SECURITY]: 'Security',
};

export function isGiftCardCaseKind(value: unknown): value is GiftCardCaseKind {
  return (GiftCardCaseKindValues as readonly unknown[]).includes(value);
}
