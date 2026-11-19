// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/ServiceCaseKind.php  (backed by int)

export const ServiceCaseKind = {
  LATE_DISPATCH: 1,
  CANCELLATION: 2,
  DOCUMENT: 3,
  GENERAL: 4,
} as const;

export type ServiceCaseKind = (typeof ServiceCaseKind)[keyof typeof ServiceCaseKind];

export const ServiceCaseKindValues: readonly ServiceCaseKind[] = Object.values(ServiceCaseKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ServiceCaseKindLabels: Record<ServiceCaseKind, string> = {
  [ServiceCaseKind.LATE_DISPATCH]: 'Late Dispatch',
  [ServiceCaseKind.CANCELLATION]: 'Cancellation',
  [ServiceCaseKind.DOCUMENT]: 'Document',
  [ServiceCaseKind.GENERAL]: 'General',
};

export function isServiceCaseKind(value: unknown): value is ServiceCaseKind {
  return (ServiceCaseKindValues as readonly unknown[]).includes(value);
}
