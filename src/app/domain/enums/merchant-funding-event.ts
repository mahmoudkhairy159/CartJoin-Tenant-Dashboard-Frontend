// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/MerchantFundingEvent.php  (backed by int)

export const MerchantFundingEvent = {
  PAYMENT_CAPTURE: 1,
  ORDER_SETTLEMENT: 2,
} as const;

export type MerchantFundingEvent = (typeof MerchantFundingEvent)[keyof typeof MerchantFundingEvent];

export const MerchantFundingEventValues: readonly MerchantFundingEvent[] = Object.values(MerchantFundingEvent);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantFundingEventLabels: Record<MerchantFundingEvent, string> = {
  [MerchantFundingEvent.PAYMENT_CAPTURE]: 'Payment Capture',
  [MerchantFundingEvent.ORDER_SETTLEMENT]: 'Order Settlement',
};

export function isMerchantFundingEvent(value: unknown): value is MerchantFundingEvent {
  return (MerchantFundingEventValues as readonly unknown[]).includes(value);
}
