// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/RecommendationEngine/App/Enums/RecommendationRail.php  (backed by int)

export const RecommendationRail = {
  RELATED: 1,
  FREQUENTLY_BOUGHT: 2,
  RECENTLY_VIEWED: 3,
  PERSONALIZED: 4,
  TRENDING: 5,
  BESTSELLER: 6,
} as const;

export type RecommendationRail = (typeof RecommendationRail)[keyof typeof RecommendationRail];

export const RecommendationRailValues: readonly RecommendationRail[] = Object.values(RecommendationRail);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RecommendationRailLabels: Record<RecommendationRail, string> = {
  [RecommendationRail.RELATED]: 'Related',
  [RecommendationRail.FREQUENTLY_BOUGHT]: 'Frequently Bought',
  [RecommendationRail.RECENTLY_VIEWED]: 'Recently Viewed',
  [RecommendationRail.PERSONALIZED]: 'Personalized',
  [RecommendationRail.TRENDING]: 'Trending',
  [RecommendationRail.BESTSELLER]: 'Bestseller',
};

export function isRecommendationRail(value: unknown): value is RecommendationRail {
  return (RecommendationRailValues as readonly unknown[]).includes(value);
}
