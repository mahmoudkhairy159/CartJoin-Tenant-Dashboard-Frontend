// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutEvidenceOutcome.php  (backed by int)

export const PayoutEvidenceOutcome = {
  PAID: 1,
  NOT_EXECUTED: 2,
} as const;

export type PayoutEvidenceOutcome = (typeof PayoutEvidenceOutcome)[keyof typeof PayoutEvidenceOutcome];

export const PayoutEvidenceOutcomeValues: readonly PayoutEvidenceOutcome[] = Object.values(PayoutEvidenceOutcome);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutEvidenceOutcomeLabels: Record<PayoutEvidenceOutcome, string> = {
  [PayoutEvidenceOutcome.PAID]: 'Paid',
  [PayoutEvidenceOutcome.NOT_EXECUTED]: 'Not Executed',
};

export function isPayoutEvidenceOutcome(value: unknown): value is PayoutEvidenceOutcome {
  return (PayoutEvidenceOutcomeValues as readonly unknown[]).includes(value);
}
