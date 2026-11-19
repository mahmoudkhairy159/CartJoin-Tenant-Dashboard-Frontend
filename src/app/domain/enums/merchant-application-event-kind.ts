// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/MerchantApplicationEventKind.php  (backed by int)

export const MerchantApplicationEventKind = {
  SUBMITTED: 1,
  REJECTED: 2,
  PROVISIONED: 3,
} as const;

export type MerchantApplicationEventKind = (typeof MerchantApplicationEventKind)[keyof typeof MerchantApplicationEventKind];

export const MerchantApplicationEventKindValues: readonly MerchantApplicationEventKind[] = Object.values(MerchantApplicationEventKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantApplicationEventKindLabels: Record<MerchantApplicationEventKind, string> = {
  [MerchantApplicationEventKind.SUBMITTED]: 'Submitted',
  [MerchantApplicationEventKind.REJECTED]: 'Rejected',
  [MerchantApplicationEventKind.PROVISIONED]: 'Provisioned',
};

export function isMerchantApplicationEventKind(value: unknown): value is MerchantApplicationEventKind {
  return (MerchantApplicationEventKindValues as readonly unknown[]).includes(value);
}
