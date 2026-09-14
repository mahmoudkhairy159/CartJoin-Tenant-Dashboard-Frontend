// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementCadence.php  (backed by int)

export const SettlementCadence = {
  WEEKLY: 1,
  BIWEEKLY: 2,
  MONTHLY: 3,
  MANUAL: 4,
} as const;

export type SettlementCadence = (typeof SettlementCadence)[keyof typeof SettlementCadence];

export const SettlementCadenceValues: readonly SettlementCadence[] = Object.values(SettlementCadence);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementCadenceLabels: Record<SettlementCadence, string> = {
  [SettlementCadence.WEEKLY]: 'Weekly',
  [SettlementCadence.BIWEEKLY]: 'Biweekly',
  [SettlementCadence.MONTHLY]: 'Monthly',
  [SettlementCadence.MANUAL]: 'Manual',
};

export function isSettlementCadence(value: unknown): value is SettlementCadence {
  return (SettlementCadenceValues as readonly unknown[]).includes(value);
}
