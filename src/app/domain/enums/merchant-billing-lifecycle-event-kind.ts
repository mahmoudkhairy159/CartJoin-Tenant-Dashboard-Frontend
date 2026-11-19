// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Subscription/App/Enums/MerchantBillingLifecycleEventKind.php  (backed by int)

export const MerchantBillingLifecycleEventKind = {
  OPENED: 1,
  PAYMENT_FAILED: 2,
  PAYMENT_RECOVERED: 3,
  SERVICE_RESTORED: 4,
  TERM_APPLIED: 5,
  RESOLVED_NO_CHARGE: 6,
  VOIDED: 7,
  INTENTIONAL_CANCEL: 8,
  CANCELLATION_SCHEDULED: 9,
  CANCELLATION_REVOKED: 10,
  CAPTURE_OBSERVED: 11,
} as const;

export type MerchantBillingLifecycleEventKind = (typeof MerchantBillingLifecycleEventKind)[keyof typeof MerchantBillingLifecycleEventKind];

export const MerchantBillingLifecycleEventKindValues: readonly MerchantBillingLifecycleEventKind[] = Object.values(MerchantBillingLifecycleEventKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantBillingLifecycleEventKindLabels: Record<MerchantBillingLifecycleEventKind, string> = {
  [MerchantBillingLifecycleEventKind.OPENED]: 'Opened',
  [MerchantBillingLifecycleEventKind.PAYMENT_FAILED]: 'Payment Failed',
  [MerchantBillingLifecycleEventKind.PAYMENT_RECOVERED]: 'Payment Recovered',
  [MerchantBillingLifecycleEventKind.SERVICE_RESTORED]: 'Service Restored',
  [MerchantBillingLifecycleEventKind.TERM_APPLIED]: 'Term Applied',
  [MerchantBillingLifecycleEventKind.RESOLVED_NO_CHARGE]: 'Resolved No Charge',
  [MerchantBillingLifecycleEventKind.VOIDED]: 'Voided',
  [MerchantBillingLifecycleEventKind.INTENTIONAL_CANCEL]: 'Intentional Cancel',
  [MerchantBillingLifecycleEventKind.CANCELLATION_SCHEDULED]: 'Cancellation Scheduled',
  [MerchantBillingLifecycleEventKind.CANCELLATION_REVOKED]: 'Cancellation Revoked',
  [MerchantBillingLifecycleEventKind.CAPTURE_OBSERVED]: 'Capture Observed',
};

export function isMerchantBillingLifecycleEventKind(value: unknown): value is MerchantBillingLifecycleEventKind {
  return (MerchantBillingLifecycleEventKindValues as readonly unknown[]).includes(value);
}
