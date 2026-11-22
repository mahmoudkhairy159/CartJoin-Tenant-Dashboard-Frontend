// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/PriceList/App/Enums/VendorAgreementState.php  (backed by int)

export const VendorAgreementState = {
  PENDING: 1,
  APPROVED: 2,
  DECLINED: 3,
} as const;

export type VendorAgreementState = (typeof VendorAgreementState)[keyof typeof VendorAgreementState];

export const VendorAgreementStateValues: readonly VendorAgreementState[] = Object.values(VendorAgreementState);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorAgreementStateLabels: Record<VendorAgreementState, string> = {
  [VendorAgreementState.PENDING]: 'Pending',
  [VendorAgreementState.APPROVED]: 'Approved',
  [VendorAgreementState.DECLINED]: 'Declined',
};

export function isVendorAgreementState(value: unknown): value is VendorAgreementState {
  return (VendorAgreementStateValues as readonly unknown[]).includes(value);
}
