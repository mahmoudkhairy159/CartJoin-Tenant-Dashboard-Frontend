// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardApprovalAction.php  (backed by int)

export const GiftCardApprovalAction = {
  ISSUE: 1,
  ADJUST: 2,
  CANCEL: 3,
} as const;

export type GiftCardApprovalAction = (typeof GiftCardApprovalAction)[keyof typeof GiftCardApprovalAction];

export const GiftCardApprovalActionValues: readonly GiftCardApprovalAction[] = Object.values(GiftCardApprovalAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardApprovalActionLabels: Record<GiftCardApprovalAction, string> = {
  [GiftCardApprovalAction.ISSUE]: 'Issue',
  [GiftCardApprovalAction.ADJUST]: 'Adjust',
  [GiftCardApprovalAction.CANCEL]: 'Cancel',
};

export function isGiftCardApprovalAction(value: unknown): value is GiftCardApprovalAction {
  return (GiftCardApprovalActionValues as readonly unknown[]).includes(value);
}
