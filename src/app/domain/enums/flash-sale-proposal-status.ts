// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/FlashSale/App/Enums/FlashSaleProposalStatus.php  (backed by int)

export const FlashSaleProposalStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
  WITHDRAWN: 4,
  SUPERSEDED: 5,
} as const;

export type FlashSaleProposalStatus = (typeof FlashSaleProposalStatus)[keyof typeof FlashSaleProposalStatus];

export const FlashSaleProposalStatusValues: readonly FlashSaleProposalStatus[] = Object.values(FlashSaleProposalStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const FlashSaleProposalStatusLabels: Record<FlashSaleProposalStatus, string> = {
  [FlashSaleProposalStatus.PENDING]: 'Pending',
  [FlashSaleProposalStatus.APPROVED]: 'Approved',
  [FlashSaleProposalStatus.REJECTED]: 'Rejected',
  [FlashSaleProposalStatus.WITHDRAWN]: 'Withdrawn',
  [FlashSaleProposalStatus.SUPERSEDED]: 'Superseded',
};

export function isFlashSaleProposalStatus(value: unknown): value is FlashSaleProposalStatus {
  return (FlashSaleProposalStatusValues as readonly unknown[]).includes(value);
}
