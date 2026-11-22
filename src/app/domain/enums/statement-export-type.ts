// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SettlementPayout/App/Enums/StatementExportType.php  (backed by int)

export const StatementExportType = {
  COMMISSION: 1,
  SETTLEMENT: 2,
} as const;

export type StatementExportType = (typeof StatementExportType)[keyof typeof StatementExportType];

export const StatementExportTypeValues: readonly StatementExportType[] = Object.values(StatementExportType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const StatementExportTypeLabels: Record<StatementExportType, string> = {
  [StatementExportType.COMMISSION]: 'Commission',
  [StatementExportType.SETTLEMENT]: 'Settlement',
};

export function isStatementExportType(value: unknown): value is StatementExportType {
  return (StatementExportTypeValues as readonly unknown[]).includes(value);
}
