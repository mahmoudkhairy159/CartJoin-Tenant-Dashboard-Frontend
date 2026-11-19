// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/ServiceCaseStatus.php  (backed by int)

export const ServiceCaseStatus = {
  OPEN: 1,
  RESPONSE_RECEIVED: 2,
  WARNING: 3,
  RESOLVED: 4,
  DISMISSED: 5,
} as const;

export type ServiceCaseStatus = (typeof ServiceCaseStatus)[keyof typeof ServiceCaseStatus];

export const ServiceCaseStatusValues: readonly ServiceCaseStatus[] = Object.values(ServiceCaseStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ServiceCaseStatusLabels: Record<ServiceCaseStatus, string> = {
  [ServiceCaseStatus.OPEN]: 'Open',
  [ServiceCaseStatus.RESPONSE_RECEIVED]: 'Response Received',
  [ServiceCaseStatus.WARNING]: 'Warning',
  [ServiceCaseStatus.RESOLVED]: 'Resolved',
  [ServiceCaseStatus.DISMISSED]: 'Dismissed',
};

export function isServiceCaseStatus(value: unknown): value is ServiceCaseStatus {
  return (ServiceCaseStatusValues as readonly unknown[]).includes(value);
}
