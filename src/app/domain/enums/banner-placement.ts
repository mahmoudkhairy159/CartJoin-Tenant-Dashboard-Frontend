// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Banner/App/Enums/BannerPlacement.php  (backed by int)

export const BannerPlacement = {
  HOMEPAGE_HERO: 1,
  HOMEPAGE_PROMO: 2,
  CATEGORY_TOP: 3,
  PRODUCT_PAGE_SIDE: 4,
  POPUP: 5,
  SIDEBAR_STICKY: 6,
} as const;

export type BannerPlacement = (typeof BannerPlacement)[keyof typeof BannerPlacement];

export const BannerPlacementValues: readonly BannerPlacement[] = Object.values(BannerPlacement);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BannerPlacementLabels: Record<BannerPlacement, string> = {
  [BannerPlacement.HOMEPAGE_HERO]: 'Homepage Hero',
  [BannerPlacement.HOMEPAGE_PROMO]: 'Homepage Promo',
  [BannerPlacement.CATEGORY_TOP]: 'Category Top',
  [BannerPlacement.PRODUCT_PAGE_SIDE]: 'Product Page Side',
  [BannerPlacement.POPUP]: 'Popup',
  [BannerPlacement.SIDEBAR_STICKY]: 'Sidebar Sticky',
};

export function isBannerPlacement(value: unknown): value is BannerPlacement {
  return (BannerPlacementValues as readonly unknown[]).includes(value);
}
