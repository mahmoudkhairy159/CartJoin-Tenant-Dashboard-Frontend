// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Reports/App/Enums/ReportGranularity.php  (backed by int)

export const ReportGranularity = {
  DAILY: 1,
  WEEKLY: 2,
  MONTHLY: 3,
} as const;

export type ReportGranularity = (typeof ReportGranularity)[keyof typeof ReportGranularity];

export const ReportGranularityValues: readonly ReportGranularity[] = Object.values(ReportGranularity);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReportGranularityLabels: Record<ReportGranularity, string> = {
  [ReportGranularity.DAILY]: 'Daily',
  [ReportGranularity.WEEKLY]: 'Weekly',
  [ReportGranularity.MONTHLY]: 'Monthly',
};

export function isReportGranularity(value: unknown): value is ReportGranularity {
  return (ReportGranularityValues as readonly unknown[]).includes(value);
}
