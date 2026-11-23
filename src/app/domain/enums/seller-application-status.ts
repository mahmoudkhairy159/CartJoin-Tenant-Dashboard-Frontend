// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Vendor/App/Enums/SellerApplicationStatus.php  (backed by int)

export const SellerApplicationStatus = {
  VerificationRequired: 1,
  Pending: 2,
  Approved: 3,
  Rejected: 4,
} as const;

export type SellerApplicationStatus = (typeof SellerApplicationStatus)[keyof typeof SellerApplicationStatus];

export const SellerApplicationStatusValues: readonly SellerApplicationStatus[] = Object.values(SellerApplicationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SellerApplicationStatusLabels: Record<SellerApplicationStatus, string> = {
  [SellerApplicationStatus.VerificationRequired]: 'Verificationrequired',
  [SellerApplicationStatus.Pending]: 'Pending',
  [SellerApplicationStatus.Approved]: 'Approved',
  [SellerApplicationStatus.Rejected]: 'Rejected',
};

export function isSellerApplicationStatus(value: unknown): value is SellerApplicationStatus {
  return (SellerApplicationStatusValues as readonly unknown[]).includes(value);
}
