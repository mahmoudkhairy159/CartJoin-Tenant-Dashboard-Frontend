// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/ShippingProvider/App/Enums/BostaRemittanceStatus.php  (backed by int)

export const BostaRemittanceStatus = {
  ATTENTION: 1,
  MATCHED: 2,
} as const;

export type BostaRemittanceStatus = (typeof BostaRemittanceStatus)[keyof typeof BostaRemittanceStatus];

export const BostaRemittanceStatusValues: readonly BostaRemittanceStatus[] = Object.values(BostaRemittanceStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BostaRemittanceStatusLabels: Record<BostaRemittanceStatus, string> = {
  [BostaRemittanceStatus.ATTENTION]: 'Attention',
  [BostaRemittanceStatus.MATCHED]: 'Matched',
};

export function isBostaRemittanceStatus(value: unknown): value is BostaRemittanceStatus {
  return (BostaRemittanceStatusValues as readonly unknown[]).includes(value);
}
