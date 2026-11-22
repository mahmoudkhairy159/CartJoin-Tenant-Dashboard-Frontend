// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/MerchantBillingLifecycleEpisodeKind.php  (backed by int)

export const MerchantBillingLifecycleEpisodeKind = {
  RENEWAL_GAP: 1,
  INITIAL_PAYMENT_FAILURE: 2,
  PAID_UNPROVISIONED: 3,
} as const;

export type MerchantBillingLifecycleEpisodeKind = (typeof MerchantBillingLifecycleEpisodeKind)[keyof typeof MerchantBillingLifecycleEpisodeKind];

export const MerchantBillingLifecycleEpisodeKindValues: readonly MerchantBillingLifecycleEpisodeKind[] = Object.values(MerchantBillingLifecycleEpisodeKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantBillingLifecycleEpisodeKindLabels: Record<MerchantBillingLifecycleEpisodeKind, string> = {
  [MerchantBillingLifecycleEpisodeKind.RENEWAL_GAP]: 'Renewal Gap',
  [MerchantBillingLifecycleEpisodeKind.INITIAL_PAYMENT_FAILURE]: 'Initial Payment Failure',
  [MerchantBillingLifecycleEpisodeKind.PAID_UNPROVISIONED]: 'Paid Unprovisioned',
};

export function isMerchantBillingLifecycleEpisodeKind(value: unknown): value is MerchantBillingLifecycleEpisodeKind {
  return (MerchantBillingLifecycleEpisodeKindValues as readonly unknown[]).includes(value);
}
