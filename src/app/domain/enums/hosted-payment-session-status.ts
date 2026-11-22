// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/HostedPaymentSessionStatus.php  (backed by int)

export const HostedPaymentSessionStatus = {
  STARTING: 1,
  READY: 2,
  REVIEW: 3,
} as const;

export type HostedPaymentSessionStatus = (typeof HostedPaymentSessionStatus)[keyof typeof HostedPaymentSessionStatus];

export const HostedPaymentSessionStatusValues: readonly HostedPaymentSessionStatus[] = Object.values(HostedPaymentSessionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const HostedPaymentSessionStatusLabels: Record<HostedPaymentSessionStatus, string> = {
  [HostedPaymentSessionStatus.STARTING]: 'Starting',
  [HostedPaymentSessionStatus.READY]: 'Ready',
  [HostedPaymentSessionStatus.REVIEW]: 'Review',
};

export function isHostedPaymentSessionStatus(value: unknown): value is HostedPaymentSessionStatus {
  return (HostedPaymentSessionStatusValues as readonly unknown[]).includes(value);
}
