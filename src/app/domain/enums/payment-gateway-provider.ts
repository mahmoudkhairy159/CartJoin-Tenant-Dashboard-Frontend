// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/PaymentGatewayProvider.php  (backed by string)

export const PaymentGatewayProvider = {
  COD: 'cod',
  BANK_TRANSFER: 'bank_transfer',
  PAYMOB: 'paymob',
  SYSTEM_CREDIT: 'system_credit',
} as const;

export type PaymentGatewayProvider = (typeof PaymentGatewayProvider)[keyof typeof PaymentGatewayProvider];

export const PaymentGatewayProviderValues: readonly PaymentGatewayProvider[] = Object.values(PaymentGatewayProvider);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PaymentGatewayProviderLabels: Record<PaymentGatewayProvider, string> = {
  [PaymentGatewayProvider.COD]: 'Cod',
  [PaymentGatewayProvider.BANK_TRANSFER]: 'Bank Transfer',
  [PaymentGatewayProvider.PAYMOB]: 'Paymob',
  [PaymentGatewayProvider.SYSTEM_CREDIT]: 'System Credit',
};

export function isPaymentGatewayProvider(value: unknown): value is PaymentGatewayProvider {
  return (PaymentGatewayProviderValues as readonly unknown[]).includes(value);
}
