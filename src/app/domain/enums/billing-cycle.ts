// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/BillingCycle.php  (backed by int)

export const BillingCycle = {
  MONTHLY: 1,
  ANNUAL: 2,
} as const;

export type BillingCycle = (typeof BillingCycle)[keyof typeof BillingCycle];

export const BillingCycleValues: readonly BillingCycle[] = Object.values(BillingCycle);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BillingCycleLabels: Record<BillingCycle, string> = {
  [BillingCycle.MONTHLY]: 'Monthly',
  [BillingCycle.ANNUAL]: 'Annual',
};

export function isBillingCycle(value: unknown): value is BillingCycle {
  return (BillingCycleValues as readonly unknown[]).includes(value);
}
