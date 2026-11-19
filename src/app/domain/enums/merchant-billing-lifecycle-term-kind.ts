// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/MerchantBillingLifecycleTermKind.php  (backed by int)

export const MerchantBillingLifecycleTermKind = {
  ENROLLMENT: 1,
  APPLIED: 2,
} as const;

export type MerchantBillingLifecycleTermKind = (typeof MerchantBillingLifecycleTermKind)[keyof typeof MerchantBillingLifecycleTermKind];

export const MerchantBillingLifecycleTermKindValues: readonly MerchantBillingLifecycleTermKind[] = Object.values(MerchantBillingLifecycleTermKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantBillingLifecycleTermKindLabels: Record<MerchantBillingLifecycleTermKind, string> = {
  [MerchantBillingLifecycleTermKind.ENROLLMENT]: 'Enrollment',
  [MerchantBillingLifecycleTermKind.APPLIED]: 'Applied',
};

export function isMerchantBillingLifecycleTermKind(value: unknown): value is MerchantBillingLifecycleTermKind {
  return (MerchantBillingLifecycleTermKindValues as readonly unknown[]).includes(value);
}
