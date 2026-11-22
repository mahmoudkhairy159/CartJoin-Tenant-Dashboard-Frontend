// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/WalletReconciliationCaseType.php  (backed by int)

export const WalletReconciliationCaseType = {
  BALANCE_DRIFT: 1,
  HELD_BALANCE_DRIFT: 2,
  STALE_HOLD: 3,
  CAPTURE_MISMATCH: 4,
  ORDER_ALLOCATION_MISMATCH: 5,
  REFUND_RESTORATION_MISMATCH: 6,
  TENANT_CURRENCY_MISMATCH: 7,
  IDEMPOTENCY_CONFLICT: 8,
  NEGATIVE_RECOVERY: 9,
  INTEGRATION_FAILURE: 10,
  SOURCE_MISMATCH: 11,
  RETAINED_HOLD: 12,
} as const;

export type WalletReconciliationCaseType = (typeof WalletReconciliationCaseType)[keyof typeof WalletReconciliationCaseType];

export const WalletReconciliationCaseTypeValues: readonly WalletReconciliationCaseType[] = Object.values(WalletReconciliationCaseType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const WalletReconciliationCaseTypeLabels: Record<WalletReconciliationCaseType, string> = {
  [WalletReconciliationCaseType.BALANCE_DRIFT]: 'Balance Drift',
  [WalletReconciliationCaseType.HELD_BALANCE_DRIFT]: 'Held Balance Drift',
  [WalletReconciliationCaseType.STALE_HOLD]: 'Stale Hold',
  [WalletReconciliationCaseType.CAPTURE_MISMATCH]: 'Capture Mismatch',
  [WalletReconciliationCaseType.ORDER_ALLOCATION_MISMATCH]: 'Order Allocation Mismatch',
  [WalletReconciliationCaseType.REFUND_RESTORATION_MISMATCH]: 'Refund Restoration Mismatch',
  [WalletReconciliationCaseType.TENANT_CURRENCY_MISMATCH]: 'Tenant Currency Mismatch',
  [WalletReconciliationCaseType.IDEMPOTENCY_CONFLICT]: 'Idempotency Conflict',
  [WalletReconciliationCaseType.NEGATIVE_RECOVERY]: 'Negative Recovery',
  [WalletReconciliationCaseType.INTEGRATION_FAILURE]: 'Integration Failure',
  [WalletReconciliationCaseType.SOURCE_MISMATCH]: 'Source Mismatch',
  [WalletReconciliationCaseType.RETAINED_HOLD]: 'Retained Hold',
};

export function isWalletReconciliationCaseType(value: unknown): value is WalletReconciliationCaseType {
  return (WalletReconciliationCaseTypeValues as readonly unknown[]).includes(value);
}
