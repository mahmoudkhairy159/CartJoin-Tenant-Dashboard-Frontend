// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9e667185. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/OrderReturn/App/Enums/ReturnRefundMethod.php  (backed by int)

export const ReturnRefundMethod = {
  ORIGINAL_PAYMENT: 1,
  STORE_CREDIT: 2,
  EXCHANGE: 3,
} as const;

export type ReturnRefundMethod = (typeof ReturnRefundMethod)[keyof typeof ReturnRefundMethod];

export const ReturnRefundMethodValues: readonly ReturnRefundMethod[] = Object.values(ReturnRefundMethod);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ReturnRefundMethodLabels: Record<ReturnRefundMethod, string> = {
  [ReturnRefundMethod.ORIGINAL_PAYMENT]: 'Original Payment',
  [ReturnRefundMethod.STORE_CREDIT]: 'Store Credit',
  [ReturnRefundMethod.EXCHANGE]: 'Exchange',
};

export function isReturnRefundMethod(value: unknown): value is ReturnRefundMethod {
  return (ReturnRefundMethodValues as readonly unknown[]).includes(value);
}
