// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Seo/App/Enums/SeoRedirectType.php  (backed by int)

export const SeoRedirectType = {
  MOVED_PERMANENTLY: 301,
  FOUND: 302,
} as const;

export type SeoRedirectType = (typeof SeoRedirectType)[keyof typeof SeoRedirectType];

export const SeoRedirectTypeValues: readonly SeoRedirectType[] = Object.values(SeoRedirectType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SeoRedirectTypeLabels: Record<SeoRedirectType, string> = {
  [SeoRedirectType.MOVED_PERMANENTLY]: 'Moved Permanently',
  [SeoRedirectType.FOUND]: 'Found',
};

export function isSeoRedirectType(value: unknown): value is SeoRedirectType {
  return (SeoRedirectTypeValues as readonly unknown[]).includes(value);
}
