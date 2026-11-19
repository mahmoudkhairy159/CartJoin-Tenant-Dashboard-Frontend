// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Reports/App/Enums/CohortWorkStatus.php  (backed by int)

export const CohortWorkStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  READY: 3,
  FAILED: 4,
} as const;

export type CohortWorkStatus = (typeof CohortWorkStatus)[keyof typeof CohortWorkStatus];

export const CohortWorkStatusValues: readonly CohortWorkStatus[] = Object.values(CohortWorkStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CohortWorkStatusLabels: Record<CohortWorkStatus, string> = {
  [CohortWorkStatus.QUEUED]: 'Queued',
  [CohortWorkStatus.PROCESSING]: 'Processing',
  [CohortWorkStatus.READY]: 'Ready',
  [CohortWorkStatus.FAILED]: 'Failed',
};

export function isCohortWorkStatus(value: unknown): value is CohortWorkStatus {
  return (CohortWorkStatusValues as readonly unknown[]).includes(value);
}
