// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardCaseSeverity.php  (backed by int)

export const GiftCardCaseSeverity = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
} as const;

export type GiftCardCaseSeverity = (typeof GiftCardCaseSeverity)[keyof typeof GiftCardCaseSeverity];

export const GiftCardCaseSeverityValues: readonly GiftCardCaseSeverity[] = Object.values(GiftCardCaseSeverity);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardCaseSeverityLabels: Record<GiftCardCaseSeverity, string> = {
  [GiftCardCaseSeverity.LOW]: 'Low',
  [GiftCardCaseSeverity.MEDIUM]: 'Medium',
  [GiftCardCaseSeverity.HIGH]: 'High',
};

export function isGiftCardCaseSeverity(value: unknown): value is GiftCardCaseSeverity {
  return (GiftCardCaseSeverityValues as readonly unknown[]).includes(value);
}
