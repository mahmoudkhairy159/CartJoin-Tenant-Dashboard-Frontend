// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/MarketplaceOps/App/Enums/ServiceCaseResponseIntent.php  (backed by int)

export const ServiceCaseResponseIntent = {
  REPLY: 1,
  APPEAL: 2,
} as const;

export type ServiceCaseResponseIntent = (typeof ServiceCaseResponseIntent)[keyof typeof ServiceCaseResponseIntent];

export const ServiceCaseResponseIntentValues: readonly ServiceCaseResponseIntent[] = Object.values(ServiceCaseResponseIntent);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ServiceCaseResponseIntentLabels: Record<ServiceCaseResponseIntent, string> = {
  [ServiceCaseResponseIntent.REPLY]: 'Reply',
  [ServiceCaseResponseIntent.APPEAL]: 'Appeal',
};

export function isServiceCaseResponseIntent(value: unknown): value is ServiceCaseResponseIntent {
  return (ServiceCaseResponseIntentValues as readonly unknown[]).includes(value);
}
