// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Loyalty/App/Enums/LoyaltyExportStatus.php  (backed by int)

export const LoyaltyExportStatus = {
  QUEUED: 1,
  PROCESSING: 2,
  COMPLETED: 3,
  FAILED: 4,
  EXPIRED: 5,
} as const;

export type LoyaltyExportStatus = (typeof LoyaltyExportStatus)[keyof typeof LoyaltyExportStatus];

export const LoyaltyExportStatusValues: readonly LoyaltyExportStatus[] = Object.values(LoyaltyExportStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LoyaltyExportStatusLabels: Record<LoyaltyExportStatus, string> = {
  [LoyaltyExportStatus.QUEUED]: 'Queued',
  [LoyaltyExportStatus.PROCESSING]: 'Processing',
  [LoyaltyExportStatus.COMPLETED]: 'Completed',
  [LoyaltyExportStatus.FAILED]: 'Failed',
  [LoyaltyExportStatus.EXPIRED]: 'Expired',
};

export function isLoyaltyExportStatus(value: unknown): value is LoyaltyExportStatus {
  return (LoyaltyExportStatusValues as readonly unknown[]).includes(value);
}
