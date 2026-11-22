// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementPaymentEvidenceKind.php  (backed by int)

export const SettlementPaymentEvidenceKind = {
  CHARGEBACK: 1,
  CHARGEBACK_REVERSAL: 2,
  MARKETPLACE_COD: 3,
  SELLER_COD: 4,
  MARKETPLACE_COD_REFUND: 5,
  SELLER_COD_REFUND: 6,
  SECOND_CHARGEBACK: 7,
} as const;

export type SettlementPaymentEvidenceKind = (typeof SettlementPaymentEvidenceKind)[keyof typeof SettlementPaymentEvidenceKind];

export const SettlementPaymentEvidenceKindValues: readonly SettlementPaymentEvidenceKind[] = Object.values(SettlementPaymentEvidenceKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementPaymentEvidenceKindLabels: Record<SettlementPaymentEvidenceKind, string> = {
  [SettlementPaymentEvidenceKind.CHARGEBACK]: 'Chargeback',
  [SettlementPaymentEvidenceKind.CHARGEBACK_REVERSAL]: 'Chargeback Reversal',
  [SettlementPaymentEvidenceKind.MARKETPLACE_COD]: 'Marketplace Cod',
  [SettlementPaymentEvidenceKind.SELLER_COD]: 'Seller Cod',
  [SettlementPaymentEvidenceKind.MARKETPLACE_COD_REFUND]: 'Marketplace Cod Refund',
  [SettlementPaymentEvidenceKind.SELLER_COD_REFUND]: 'Seller Cod Refund',
  [SettlementPaymentEvidenceKind.SECOND_CHARGEBACK]: 'Second Chargeback',
};

export function isSettlementPaymentEvidenceKind(value: unknown): value is SettlementPaymentEvidenceKind {
  return (SettlementPaymentEvidenceKindValues as readonly unknown[]).includes(value);
}
