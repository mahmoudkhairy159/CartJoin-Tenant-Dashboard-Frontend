// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 54fbcbd0. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardApprovalStatus.php  (backed by int)

export const GiftCardApprovalStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
} as const;

export type GiftCardApprovalStatus = (typeof GiftCardApprovalStatus)[keyof typeof GiftCardApprovalStatus];

export const GiftCardApprovalStatusValues: readonly GiftCardApprovalStatus[] = Object.values(GiftCardApprovalStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardApprovalStatusLabels: Record<GiftCardApprovalStatus, string> = {
  [GiftCardApprovalStatus.PENDING]: 'Pending',
  [GiftCardApprovalStatus.APPROVED]: 'Approved',
  [GiftCardApprovalStatus.REJECTED]: 'Rejected',
};

export function isGiftCardApprovalStatus(value: unknown): value is GiftCardApprovalStatus {
  return (GiftCardApprovalStatusValues as readonly unknown[]).includes(value);
}
