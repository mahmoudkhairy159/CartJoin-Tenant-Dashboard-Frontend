// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/DispatchEvidence.php  (backed by int)

export const DispatchEvidence = {
  AWAITING: 1,
  RECORDED: 2,
  TIME_UNKNOWN: 3,
} as const;

export type DispatchEvidence = (typeof DispatchEvidence)[keyof typeof DispatchEvidence];

export const DispatchEvidenceValues: readonly DispatchEvidence[] = Object.values(DispatchEvidence);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const DispatchEvidenceLabels: Record<DispatchEvidence, string> = {
  [DispatchEvidence.AWAITING]: 'Awaiting',
  [DispatchEvidence.RECORDED]: 'Recorded',
  [DispatchEvidence.TIME_UNKNOWN]: 'Time Unknown',
};

export function isDispatchEvidence(value: unknown): value is DispatchEvidence {
  return (DispatchEvidenceValues as readonly unknown[]).includes(value);
}
