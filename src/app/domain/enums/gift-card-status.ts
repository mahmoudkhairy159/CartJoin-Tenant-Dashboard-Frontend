// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 583f2492. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/GiftCard/App/Enums/GiftCardStatus.php  (backed by int)

export const GiftCardStatus = {
  PENDING_PAYMENT: 1,
  PENDING_ACTIVATION: 2,
  ACTIVE: 3,
  DEPLETED: 4,
  EXPIRED: 5,
  CANCELLED: 6,
  SUSPENDED: 7,
} as const;

export type GiftCardStatus = (typeof GiftCardStatus)[keyof typeof GiftCardStatus];

export const GiftCardStatusValues: readonly GiftCardStatus[] = Object.values(GiftCardStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GiftCardStatusLabels: Record<GiftCardStatus, string> = {
  [GiftCardStatus.PENDING_PAYMENT]: 'Pending Payment',
  [GiftCardStatus.PENDING_ACTIVATION]: 'Pending Activation',
  [GiftCardStatus.ACTIVE]: 'Active',
  [GiftCardStatus.DEPLETED]: 'Depleted',
  [GiftCardStatus.EXPIRED]: 'Expired',
  [GiftCardStatus.CANCELLED]: 'Cancelled',
  [GiftCardStatus.SUSPENDED]: 'Suspended',
};

export function isGiftCardStatus(value: unknown): value is GiftCardStatus {
  return (GiftCardStatusValues as readonly unknown[]).includes(value);
}
