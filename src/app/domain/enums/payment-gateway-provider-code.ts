// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/PaymentGatewayProviderCode.php  (backed by int)

export const PaymentGatewayProviderCode = {
  COD: 1,
  BANK_TRANSFER: 2,
  PAYMOB: 3,
} as const;

export type PaymentGatewayProviderCode = (typeof PaymentGatewayProviderCode)[keyof typeof PaymentGatewayProviderCode];

export const PaymentGatewayProviderCodeValues: readonly PaymentGatewayProviderCode[] = Object.values(PaymentGatewayProviderCode);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentGatewayProviderCodeLabels: Record<PaymentGatewayProviderCode, string> = {
  [PaymentGatewayProviderCode.COD]: 'Cod',
  [PaymentGatewayProviderCode.BANK_TRANSFER]: 'Bank Transfer',
  [PaymentGatewayProviderCode.PAYMOB]: 'Paymob',
};

export function isPaymentGatewayProviderCode(value: unknown): value is PaymentGatewayProviderCode {
  return (PaymentGatewayProviderCodeValues as readonly unknown[]).includes(value);
}
