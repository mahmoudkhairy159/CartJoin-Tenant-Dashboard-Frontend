// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/BillingNoticeMode.php  (backed by int)

export const BillingNoticeMode = {
  IN_APP: 1,
  IN_APP_AND_EMAIL: 2,
} as const;

export type BillingNoticeMode = (typeof BillingNoticeMode)[keyof typeof BillingNoticeMode];

export const BillingNoticeModeValues: readonly BillingNoticeMode[] = Object.values(BillingNoticeMode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const BillingNoticeModeLabels: Record<BillingNoticeMode, string> = {
  [BillingNoticeMode.IN_APP]: 'In App',
  [BillingNoticeMode.IN_APP_AND_EMAIL]: 'In App And Email',
};

export function isBillingNoticeMode(value: unknown): value is BillingNoticeMode {
  return (BillingNoticeModeValues as readonly unknown[]).includes(value);
}
