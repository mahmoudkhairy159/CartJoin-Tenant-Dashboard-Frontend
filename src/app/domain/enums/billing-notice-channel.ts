// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/BillingNoticeChannel.php  (backed by int)

export const BillingNoticeChannel = {
  IN_APP: 1,
  EMAIL: 2,
} as const;

export type BillingNoticeChannel = (typeof BillingNoticeChannel)[keyof typeof BillingNoticeChannel];

export const BillingNoticeChannelValues: readonly BillingNoticeChannel[] = Object.values(BillingNoticeChannel);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BillingNoticeChannelLabels: Record<BillingNoticeChannel, string> = {
  [BillingNoticeChannel.IN_APP]: 'In App',
  [BillingNoticeChannel.EMAIL]: 'Email',
};

export function isBillingNoticeChannel(value: unknown): value is BillingNoticeChannel {
  return (BillingNoticeChannelValues as readonly unknown[]).includes(value);
}
