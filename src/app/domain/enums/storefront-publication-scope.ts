// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Storefront/App/Enums/StorefrontPublicationScope.php  (backed by int)

export const StorefrontPublicationScope = {
  BASELINE: 1,
  DESIGN: 2,
  HOME: 3,
} as const;

export type StorefrontPublicationScope = (typeof StorefrontPublicationScope)[keyof typeof StorefrontPublicationScope];

export const StorefrontPublicationScopeValues: readonly StorefrontPublicationScope[] = Object.values(StorefrontPublicationScope);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const StorefrontPublicationScopeLabels: Record<StorefrontPublicationScope, string> = {
  [StorefrontPublicationScope.BASELINE]: 'Baseline',
  [StorefrontPublicationScope.DESIGN]: 'Design',
  [StorefrontPublicationScope.HOME]: 'Home',
};

export function isStorefrontPublicationScope(value: unknown): value is StorefrontPublicationScope {
  return (StorefrontPublicationScopeValues as readonly unknown[]).includes(value);
}
