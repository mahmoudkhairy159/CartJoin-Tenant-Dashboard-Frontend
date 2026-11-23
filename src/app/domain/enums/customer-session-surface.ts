// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/CustomerSessionSurface.php  (backed by int)

export const CustomerSessionSurface = {
  Storefront: 1,
  Platform: 2,
} as const;

export type CustomerSessionSurface = (typeof CustomerSessionSurface)[keyof typeof CustomerSessionSurface];

export const CustomerSessionSurfaceValues: readonly CustomerSessionSurface[] = Object.values(CustomerSessionSurface);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CustomerSessionSurfaceLabels: Record<CustomerSessionSurface, string> = {
  [CustomerSessionSurface.Storefront]: 'Storefront',
  [CustomerSessionSurface.Platform]: 'Platform',
};

export function isCustomerSessionSurface(value: unknown): value is CustomerSessionSurface {
  return (CustomerSessionSurfaceValues as readonly unknown[]).includes(value);
}
