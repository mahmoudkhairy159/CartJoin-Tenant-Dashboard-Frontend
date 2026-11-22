// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/PriceList/App/Enums/PriceListFundingOwner.php  (backed by int)

export const PriceListFundingOwner = {
  VENDOR: 1,
  TENANT: 2,
} as const;

export type PriceListFundingOwner = (typeof PriceListFundingOwner)[keyof typeof PriceListFundingOwner];

export const PriceListFundingOwnerValues: readonly PriceListFundingOwner[] = Object.values(PriceListFundingOwner);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PriceListFundingOwnerLabels: Record<PriceListFundingOwner, string> = {
  [PriceListFundingOwner.VENDOR]: 'Vendor',
  [PriceListFundingOwner.TENANT]: 'Tenant',
};

export function isPriceListFundingOwner(value: unknown): value is PriceListFundingOwner {
  return (PriceListFundingOwnerValues as readonly unknown[]).includes(value);
}
