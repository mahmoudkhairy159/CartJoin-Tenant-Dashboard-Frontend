// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementLineType.php  (backed by int)

export const SettlementLineType = {
  SALE: 1,
  COMMISSION: 2,
  REFUND: 3,
  RETURN: 4,
  CHARGEBACK: 5,
  FEE: 6,
  MANUAL_ADJUSTMENT: 7,
  CARRY_FORWARD: 8,
} as const;

export type SettlementLineType = (typeof SettlementLineType)[keyof typeof SettlementLineType];

export const SettlementLineTypeValues: readonly SettlementLineType[] = Object.values(SettlementLineType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementLineTypeLabels: Record<SettlementLineType, string> = {
  [SettlementLineType.SALE]: 'Sale',
  [SettlementLineType.COMMISSION]: 'Commission',
  [SettlementLineType.REFUND]: 'Refund',
  [SettlementLineType.RETURN]: 'Return',
  [SettlementLineType.CHARGEBACK]: 'Chargeback',
  [SettlementLineType.FEE]: 'Fee',
  [SettlementLineType.MANUAL_ADJUSTMENT]: 'Manual Adjustment',
  [SettlementLineType.CARRY_FORWARD]: 'Carry Forward',
};

export function isSettlementLineType(value: unknown): value is SettlementLineType {
  return (SettlementLineTypeValues as readonly unknown[]).includes(value);
}
