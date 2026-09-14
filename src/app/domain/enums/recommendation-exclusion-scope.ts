// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/RecommendationEngine/App/Enums/RecommendationExclusionScope.php  (backed by int)

export const RecommendationExclusionScope = {
  ALL: 1,
  SIMILAR: 2,
  FBT: 3,
  PERSONALIZED: 4,
  TRENDING: 5,
} as const;

export type RecommendationExclusionScope = (typeof RecommendationExclusionScope)[keyof typeof RecommendationExclusionScope];

export const RecommendationExclusionScopeValues: readonly RecommendationExclusionScope[] = Object.values(RecommendationExclusionScope);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const RecommendationExclusionScopeLabels: Record<RecommendationExclusionScope, string> = {
  [RecommendationExclusionScope.ALL]: 'All',
  [RecommendationExclusionScope.SIMILAR]: 'Similar',
  [RecommendationExclusionScope.FBT]: 'Fbt',
  [RecommendationExclusionScope.PERSONALIZED]: 'Personalized',
  [RecommendationExclusionScope.TRENDING]: 'Trending',
};

export function isRecommendationExclusionScope(value: unknown): value is RecommendationExclusionScope {
  return (RecommendationExclusionScopeValues as readonly unknown[]).includes(value);
}
