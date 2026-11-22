// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/PriceList/App/Enums/PriceListCsvStatus.php  (backed by int)

export const PriceListCsvStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  READY: 3,
  INVALID: 4,
  APPLIED: 5,
  FAILED: 6,
} as const;

export type PriceListCsvStatus = (typeof PriceListCsvStatus)[keyof typeof PriceListCsvStatus];

export const PriceListCsvStatusValues: readonly PriceListCsvStatus[] = Object.values(PriceListCsvStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PriceListCsvStatusLabels: Record<PriceListCsvStatus, string> = {
  [PriceListCsvStatus.QUEUED]: 'Queued',
  [PriceListCsvStatus.PROCESSING]: 'Processing',
  [PriceListCsvStatus.READY]: 'Ready',
  [PriceListCsvStatus.INVALID]: 'Invalid',
  [PriceListCsvStatus.APPLIED]: 'Applied',
  [PriceListCsvStatus.FAILED]: 'Failed',
};

export function isPriceListCsvStatus(value: unknown): value is PriceListCsvStatus {
  return (PriceListCsvStatusValues as readonly unknown[]).includes(value);
}
