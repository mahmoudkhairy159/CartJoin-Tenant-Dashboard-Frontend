// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Wallet/App/Enums/OrderWalletPaymentStatus.php  (backed by int)

export const OrderWalletPaymentStatus = {
  RESERVED: 1,
  CAPTURED: 2,
  RELEASED: 3,
  RECOVERY_REQUIRED: 4,
} as const;

export type OrderWalletPaymentStatus = (typeof OrderWalletPaymentStatus)[keyof typeof OrderWalletPaymentStatus];

export const OrderWalletPaymentStatusValues: readonly OrderWalletPaymentStatus[] = Object.values(OrderWalletPaymentStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderWalletPaymentStatusLabels: Record<OrderWalletPaymentStatus, string> = {
  [OrderWalletPaymentStatus.RESERVED]: 'Reserved',
  [OrderWalletPaymentStatus.CAPTURED]: 'Captured',
  [OrderWalletPaymentStatus.RELEASED]: 'Released',
  [OrderWalletPaymentStatus.RECOVERY_REQUIRED]: 'Recovery Required',
};

export function isOrderWalletPaymentStatus(value: unknown): value is OrderWalletPaymentStatus {
  return (OrderWalletPaymentStatusValues as readonly unknown[]).includes(value);
}
