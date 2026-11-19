// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Commission/App/Enums/CommissionStatus.php  (backed by int)

export const CommissionStatus = {
  PENDING: 1,
  AVAILABLE: 2,
  SETTLED: 3,
  REVERSED: 4,
} as const;

export type CommissionStatus = (typeof CommissionStatus)[keyof typeof CommissionStatus];

export const CommissionStatusValues: readonly CommissionStatus[] = Object.values(CommissionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommissionStatusLabels: Record<CommissionStatus, string> = {
  [CommissionStatus.PENDING]: 'Pending',
  [CommissionStatus.AVAILABLE]: 'Available',
  [CommissionStatus.SETTLED]: 'Settled',
  [CommissionStatus.REVERSED]: 'Reversed',
};

export function isCommissionStatus(value: unknown): value is CommissionStatus {
  return (CommissionStatusValues as readonly unknown[]).includes(value);
}
