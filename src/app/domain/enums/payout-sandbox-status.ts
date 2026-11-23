// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/PayoutSandboxStatus.php  (backed by int)

export const PayoutSandboxStatus = {
  QUEUED: 1,
  UNKNOWN: 2,
  PENDING: 3,
  CREDITED: 4,
  REFUSED: 5,
  RETURNED: 6,
} as const;

export type PayoutSandboxStatus = (typeof PayoutSandboxStatus)[keyof typeof PayoutSandboxStatus];

export const PayoutSandboxStatusValues: readonly PayoutSandboxStatus[] = Object.values(PayoutSandboxStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PayoutSandboxStatusLabels: Record<PayoutSandboxStatus, string> = {
  [PayoutSandboxStatus.QUEUED]: 'Queued',
  [PayoutSandboxStatus.UNKNOWN]: 'Unknown',
  [PayoutSandboxStatus.PENDING]: 'Pending',
  [PayoutSandboxStatus.CREDITED]: 'Credited',
  [PayoutSandboxStatus.REFUSED]: 'Refused',
  [PayoutSandboxStatus.RETURNED]: 'Returned',
};

export function isPayoutSandboxStatus(value: unknown): value is PayoutSandboxStatus {
  return (PayoutSandboxStatusValues as readonly unknown[]).includes(value);
}
