// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/ServiceCaseEventKind.php  (backed by int)

export const ServiceCaseEventKind = {
  OPENED: 1,
  RESPONSE: 2,
  APPEAL: 3,
  REVIEW: 4,
  ASSIGNMENT: 5,
} as const;

export type ServiceCaseEventKind = (typeof ServiceCaseEventKind)[keyof typeof ServiceCaseEventKind];

export const ServiceCaseEventKindValues: readonly ServiceCaseEventKind[] = Object.values(ServiceCaseEventKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ServiceCaseEventKindLabels: Record<ServiceCaseEventKind, string> = {
  [ServiceCaseEventKind.OPENED]: 'Opened',
  [ServiceCaseEventKind.RESPONSE]: 'Response',
  [ServiceCaseEventKind.APPEAL]: 'Appeal',
  [ServiceCaseEventKind.REVIEW]: 'Review',
  [ServiceCaseEventKind.ASSIGNMENT]: 'Assignment',
};

export function isServiceCaseEventKind(value: unknown): value is ServiceCaseEventKind {
  return (ServiceCaseEventKindValues as readonly unknown[]).includes(value);
}
