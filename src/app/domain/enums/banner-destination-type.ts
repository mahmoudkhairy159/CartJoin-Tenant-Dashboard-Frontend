// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Banner/App/Enums/BannerDestinationType.php  (backed by int)

export const BannerDestinationType = {
  PRODUCT: 1,
  CATEGORY: 2,
  PAGE: 3,
  FLASH_SALE: 4,
} as const;

export type BannerDestinationType = (typeof BannerDestinationType)[keyof typeof BannerDestinationType];

export const BannerDestinationTypeValues: readonly BannerDestinationType[] = Object.values(BannerDestinationType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BannerDestinationTypeLabels: Record<BannerDestinationType, string> = {
  [BannerDestinationType.PRODUCT]: 'Product',
  [BannerDestinationType.CATEGORY]: 'Category',
  [BannerDestinationType.PAGE]: 'Page',
  [BannerDestinationType.FLASH_SALE]: 'Flash Sale',
};

export function isBannerDestinationType(value: unknown): value is BannerDestinationType {
  return (BannerDestinationTypeValues as readonly unknown[]).includes(value);
}
