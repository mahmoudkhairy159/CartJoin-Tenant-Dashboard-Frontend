// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 04e44e81. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/SubscriptionStatus.php  (backed by int)

export const SubscriptionStatus = {
  TRIALING: 1,
  ACTIVE: 2,
  PAST_DUE: 3,
  SUSPENDED: 4,
  CANCELLED: 5,
  EXPIRED: 6,
} as const;

export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

export const SubscriptionStatusValues: readonly SubscriptionStatus[] = Object.values(SubscriptionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SubscriptionStatusLabels: Record<SubscriptionStatus, string> = {
  [SubscriptionStatus.TRIALING]: 'Trialing',
  [SubscriptionStatus.ACTIVE]: 'Active',
  [SubscriptionStatus.PAST_DUE]: 'Past Due',
  [SubscriptionStatus.SUSPENDED]: 'Suspended',
  [SubscriptionStatus.CANCELLED]: 'Cancelled',
  [SubscriptionStatus.EXPIRED]: 'Expired',
};

export function isSubscriptionStatus(value: unknown): value is SubscriptionStatus {
  return (SubscriptionStatusValues as readonly unknown[]).includes(value);
}
