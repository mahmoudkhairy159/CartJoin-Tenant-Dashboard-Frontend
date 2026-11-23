// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/PriceList/App/Enums/PriceListAudience.php  (backed by int)

export const PriceListAudience = {
  TENANT_WIDE: 1,
  CUSTOMER_GROUP: 2,
} as const;

export type PriceListAudience = (typeof PriceListAudience)[keyof typeof PriceListAudience];

export const PriceListAudienceValues: readonly PriceListAudience[] = Object.values(PriceListAudience);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PriceListAudienceLabels: Record<PriceListAudience, string> = {
  [PriceListAudience.TENANT_WIDE]: 'Tenant Wide',
  [PriceListAudience.CUSTOMER_GROUP]: 'Customer Group',
};

export function isPriceListAudience(value: unknown): value is PriceListAudience {
  return (PriceListAudienceValues as readonly unknown[]).includes(value);
}
