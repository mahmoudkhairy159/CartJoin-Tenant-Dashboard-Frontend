// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/ShipmentEvidenceSource.php  (backed by int)

export const ShipmentEvidenceSource = {
  AUTHENTICATED_CARRIER: 1,
  STORE_CONFIRMATION: 2,
  VENDOR_CLAIM: 3,
  LEGACY: 4,
} as const;

export type ShipmentEvidenceSource = (typeof ShipmentEvidenceSource)[keyof typeof ShipmentEvidenceSource];

export const ShipmentEvidenceSourceValues: readonly ShipmentEvidenceSource[] = Object.values(ShipmentEvidenceSource);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShipmentEvidenceSourceLabels: Record<ShipmentEvidenceSource, string> = {
  [ShipmentEvidenceSource.AUTHENTICATED_CARRIER]: 'Authenticated Carrier',
  [ShipmentEvidenceSource.STORE_CONFIRMATION]: 'Store Confirmation',
  [ShipmentEvidenceSource.VENDOR_CLAIM]: 'Vendor Claim',
  [ShipmentEvidenceSource.LEGACY]: 'Legacy',
};

export function isShipmentEvidenceSource(value: unknown): value is ShipmentEvidenceSource {
  return (ShipmentEvidenceSourceValues as readonly unknown[]).includes(value);
}
