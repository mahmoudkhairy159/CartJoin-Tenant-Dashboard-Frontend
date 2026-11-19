// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit df2d64de. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/ReturnItemCondition.php  (backed by int)

export const ReturnItemCondition = {
  NEW: 1,
  GOOD: 2,
  DAMAGED: 3,
  UNUSABLE: 4,
} as const;

export type ReturnItemCondition = (typeof ReturnItemCondition)[keyof typeof ReturnItemCondition];

export const ReturnItemConditionValues: readonly ReturnItemCondition[] = Object.values(ReturnItemCondition);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReturnItemConditionLabels: Record<ReturnItemCondition, string> = {
  [ReturnItemCondition.NEW]: 'New',
  [ReturnItemCondition.GOOD]: 'Good',
  [ReturnItemCondition.DAMAGED]: 'Damaged',
  [ReturnItemCondition.UNUSABLE]: 'Unusable',
};

export function isReturnItemCondition(value: unknown): value is ReturnItemCondition {
  return (ReturnItemConditionValues as readonly unknown[]).includes(value);
}
