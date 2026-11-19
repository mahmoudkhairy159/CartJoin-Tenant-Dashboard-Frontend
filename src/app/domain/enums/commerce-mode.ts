// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit b9fd32e8. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/CommerceMode.php  (backed by int)

export const CommerceMode = {
  STORE: 1,
  MARKETPLACE: 2,
} as const;

export type CommerceMode = (typeof CommerceMode)[keyof typeof CommerceMode];

export const CommerceModeValues: readonly CommerceMode[] = Object.values(CommerceMode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CommerceModeLabels: Record<CommerceMode, string> = {
  [CommerceMode.STORE]: 'Store',
  [CommerceMode.MARKETPLACE]: 'Marketplace',
};

export function isCommerceMode(value: unknown): value is CommerceMode {
  return (CommerceModeValues as readonly unknown[]).includes(value);
}
