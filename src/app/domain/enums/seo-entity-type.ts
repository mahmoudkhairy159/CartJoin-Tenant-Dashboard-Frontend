// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Seo/App/Enums/SeoEntityType.php  (backed by int)

export const SeoEntityType = {
  PRODUCT: 1,
  CATEGORY: 2,
  PAGE: 3,
  BRAND: 4,
} as const;

export type SeoEntityType = (typeof SeoEntityType)[keyof typeof SeoEntityType];

export const SeoEntityTypeValues: readonly SeoEntityType[] = Object.values(SeoEntityType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SeoEntityTypeLabels: Record<SeoEntityType, string> = {
  [SeoEntityType.PRODUCT]: 'Product',
  [SeoEntityType.CATEGORY]: 'Category',
  [SeoEntityType.PAGE]: 'Page',
  [SeoEntityType.BRAND]: 'Brand',
};

export function isSeoEntityType(value: unknown): value is SeoEntityType {
  return (SeoEntityTypeValues as readonly unknown[]).includes(value);
}
