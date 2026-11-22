// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Cms/App/Enums/NavigationMenuItemLinkType.php  (backed by int)

export const NavigationMenuItemLinkType = {
  CMS_PAGE: 1,
  CATEGORY: 2,
  EXTERNAL: 3,
  NONE: 4,
  PRODUCT: 5,
} as const;

export type NavigationMenuItemLinkType = (typeof NavigationMenuItemLinkType)[keyof typeof NavigationMenuItemLinkType];

export const NavigationMenuItemLinkTypeValues: readonly NavigationMenuItemLinkType[] = Object.values(NavigationMenuItemLinkType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const NavigationMenuItemLinkTypeLabels: Record<NavigationMenuItemLinkType, string> = {
  [NavigationMenuItemLinkType.CMS_PAGE]: 'Cms Page',
  [NavigationMenuItemLinkType.CATEGORY]: 'Category',
  [NavigationMenuItemLinkType.EXTERNAL]: 'External',
  [NavigationMenuItemLinkType.NONE]: 'None',
  [NavigationMenuItemLinkType.PRODUCT]: 'Product',
};

export function isNavigationMenuItemLinkType(value: unknown): value is NavigationMenuItemLinkType {
  return (NavigationMenuItemLinkTypeValues as readonly unknown[]).includes(value);
}
