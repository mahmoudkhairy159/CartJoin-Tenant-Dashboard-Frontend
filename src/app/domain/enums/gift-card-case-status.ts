// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 54fbcbd0. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardCaseStatus.php  (backed by int)

export const GiftCardCaseStatus = {
  OPEN: 1,
  ACKNOWLEDGED: 2,
  INVESTIGATING: 3,
  RESOLVED: 4,
  DISMISSED: 5,
} as const;

export type GiftCardCaseStatus = (typeof GiftCardCaseStatus)[keyof typeof GiftCardCaseStatus];

export const GiftCardCaseStatusValues: readonly GiftCardCaseStatus[] = Object.values(GiftCardCaseStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardCaseStatusLabels: Record<GiftCardCaseStatus, string> = {
  [GiftCardCaseStatus.OPEN]: 'Open',
  [GiftCardCaseStatus.ACKNOWLEDGED]: 'Acknowledged',
  [GiftCardCaseStatus.INVESTIGATING]: 'Investigating',
  [GiftCardCaseStatus.RESOLVED]: 'Resolved',
  [GiftCardCaseStatus.DISMISSED]: 'Dismissed',
};

export function isGiftCardCaseStatus(value: unknown): value is GiftCardCaseStatus {
  return (GiftCardCaseStatusValues as readonly unknown[]).includes(value);
}
