// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/ServiceTargetReason.php  (backed by int)

export const ServiceTargetReason = {
  MONITORED: 1,
  NO_POLICY: 2,
  NO_ACCEPTANCE: 3,
  CLOCK_DISABLED: 4,
  NO_CONFIRMATION_EVIDENCE: 5,
} as const;

export type ServiceTargetReason = (typeof ServiceTargetReason)[keyof typeof ServiceTargetReason];

export const ServiceTargetReasonValues: readonly ServiceTargetReason[] = Object.values(ServiceTargetReason);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ServiceTargetReasonLabels: Record<ServiceTargetReason, string> = {
  [ServiceTargetReason.MONITORED]: 'Monitored',
  [ServiceTargetReason.NO_POLICY]: 'No Policy',
  [ServiceTargetReason.NO_ACCEPTANCE]: 'No Acceptance',
  [ServiceTargetReason.CLOCK_DISABLED]: 'Clock Disabled',
  [ServiceTargetReason.NO_CONFIRMATION_EVIDENCE]: 'No Confirmation Evidence',
};

export function isServiceTargetReason(value: unknown): value is ServiceTargetReason {
  return (ServiceTargetReasonValues as readonly unknown[]).includes(value);
}
