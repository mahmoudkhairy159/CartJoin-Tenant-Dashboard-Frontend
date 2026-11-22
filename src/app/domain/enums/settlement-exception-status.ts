// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/SettlementExceptionStatus.php  (backed by int)

export const SettlementExceptionStatus = {
  OPEN: 1,
  ACKNOWLEDGED: 2,
  RESOLVED: 3,
} as const;

export type SettlementExceptionStatus = (typeof SettlementExceptionStatus)[keyof typeof SettlementExceptionStatus];

export const SettlementExceptionStatusValues: readonly SettlementExceptionStatus[] = Object.values(SettlementExceptionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettlementExceptionStatusLabels: Record<SettlementExceptionStatus, string> = {
  [SettlementExceptionStatus.OPEN]: 'Open',
  [SettlementExceptionStatus.ACKNOWLEDGED]: 'Acknowledged',
  [SettlementExceptionStatus.RESOLVED]: 'Resolved',
};

export function isSettlementExceptionStatus(value: unknown): value is SettlementExceptionStatus {
  return (SettlementExceptionStatusValues as readonly unknown[]).includes(value);
}
